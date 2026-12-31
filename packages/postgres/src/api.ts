import { FlowError, interpolate, type ApiCall, type Answers, type Principal } from '@flowminate/core'

export const apiMigration = `
ALTER TABLE flowminate.deliveries
 ADD COLUMN sequence_no bigint GENERATED ALWAYS AS IDENTITY,
 ADD COLUMN api jsonb,
 ADD COLUMN output jsonb;
CREATE INDEX delivery_order ON flowminate.deliveries(tenant,run_id,sequence_no);`

export interface ApiContext {
  actor: Principal
  inputs: Answers
  path?: string
  deliveryId: string
  signal: AbortSignal
}
export interface ApiOperation {
  inputs: readonly string[]
  outputs: readonly string[]
  paths?: readonly string[]
  simulated?: boolean
  execute: (ctx: ApiContext) => Promise<unknown>
}
export type ServerApis = Record<string, ApiOperation>

export function operationFor(apis: ServerApis, call: ApiCall) {
  const spec = Object.hasOwn(apis, call.operation) ? apis[call.operation] : undefined
  if (
    !spec ||
    Object.keys(call.inputs).length !== spec.inputs.length ||
    spec.inputs.some((key) => !Object.hasOwn(call.inputs, key)) ||
    (spec.paths ? !call.path || !spec.paths.includes(call.path) : call.path !== undefined)
  )
    throw new FlowError('invalid')
  return spec
}

export function resolveInputs(config: Answers, data: Answers) {
  return Object.fromEntries(
    Object.entries(config).map(([key, value]) => {
      for (const match of value.matchAll(/\{\{([\w-]+\.[\w-]+)\}\}/g)) {
        if (!Object.hasOwn(data, match[1]!)) throw new FlowError('fields')
      }
      return [key, interpolate(value, data)]
    }),
  )
}

export async function callApi(
  apis: ServerApis,
  call: ApiCall,
  actor: Principal,
  deliveryId: string,
  data: Answers,
) {
  const spec = operationFor(apis, call)
  const result = await spec.execute({
    actor,
    inputs: resolveInputs(call.inputs, data),
    path: call.path,
    deliveryId,
    signal: AbortSignal.timeout(10000),
  })
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new FlowError('invalid')
  const output = Object.fromEntries(
    spec.outputs.map((key) => {
      const value = (result as Record<string, unknown>)[key]
      if (
        !Object.hasOwn(result, key) ||
        !['string', 'number', 'boolean'].includes(typeof value) ||
        String(value).length > 1500
      )
        throw new FlowError('invalid')
      return [key, String(value)]
    }),
  )
  return { output, state: spec.simulated ? 'simulated' : 'delivered' }
}

export function httpOperation(
  options: {
    baseUrl: string
    paths: readonly string[]
    inputs: readonly string[]
    outputs: readonly string[]
    headers?: (tenant: string) => Promise<Record<string, string>>
  },
  send = fetch,
): ApiOperation {
  const base = new URL(options.baseUrl)
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash)
    throw new Error('Expected an HTTPS base URL')
  if (!base.pathname.endsWith('/')) base.pathname += '/'
  const urls = new Map(
    options.paths.map((path) => {
      if (!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(path)) throw new Error('Unsafe API path')
      return [path, new URL(path, base)]
    }),
  )
  return {
    ...options,
    async execute({ actor, path, inputs, deliveryId, signal }) {
      const url = path && urls.get(path)
      if (!url) throw new FlowError('invalid')
      const res = await send(url, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          ...(await options.headers?.(actor.tenant)),
          'Content-Type': 'application/json',
          'Idempotency-Key': deliveryId,
        },
        body: JSON.stringify(inputs),
      })
      if (!res.ok || !res.body) throw new Error('API request failed')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let text = '',
        bytes = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        bytes += value.length
        if (bytes > 65536) {
          await reader.cancel()
          throw new Error('API response too large')
        }
        text += decoder.decode(value, { stream: true })
      }
      return JSON.parse(text + decoder.decode())
    },
  }
}
