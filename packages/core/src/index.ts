import { z } from 'zod'

export const field = z.strictObject({
  fieldId: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
    .refine((key) => !(key in Object.prototype)),
  type: z.enum(['text', 'textarea', 'number', 'email', 'tel', 'url', 'select', 'radio', 'checkbox']),
  gridColumn: z.int().min(1).max(48).optional(),
  gridRow: z.int().min(1).max(100).optional(),
  rows: z.int().min(1).max(40).optional(),
  description: z.string().max(240).optional(),
  options: z
    .array(
      z.union([
        z.string().max(120),
        z.strictObject({
          value: z.union([z.string().max(120), z.number()]),
          label: z.union([z.string().max(120), z.number()]),
          disabled: z.boolean().optional(),
        }),
      ]),
    )
    .max(80)
    .optional(),
  label: z.string().trim().min(1).max(100),
  required: z.boolean().optional(),
  placeholder: z.string().max(160).optional(),
})
export type Field = z.infer<typeof field>
const fields = z.array(field).min(1).max(24)
const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
export const processKey = id
const form = { fields, columns: z.int().min(1).max(48).optional() }
const apiCall = z.strictObject({
  operation: id,
  path: z
    .string()
    .max(160)
    .regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/)
    .optional(),
  inputs: z
    .record(
      id.refine(
        (k) =>
          !(k in Object.prototype) && !/(token|password|secret|apiKey|credential|authorization)/i.test(k),
      ),
      z.string().max(1000),
    )
    .refine((inputs) => Object.keys(inputs).length <= 20),
})
export type ApiCall = z.infer<typeof apiCall>
const base = {
  custom: z
    .strictObject({ type: z.string().trim().min(1).max(50), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) })
    .optional(),
  api: apiCall.optional(),
  id,
  label: z.string().trim().min(1).max(72),
  x: z.number().min(-5000).max(5000),
  y: z.number().min(-5000).max(5000),
}
export const step = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('quote'), ...form }),
  z.strictObject({ ...base, kind: z.literal('start'), ...form }),
  z.strictObject({ ...base, kind: z.literal('task'), ...form }),
  z.strictObject({ ...base, kind: z.literal('end') }),
  z.strictObject({
    ...base,
    kind: z.literal('action'),
    action: id,
    config: z.record(
      id.refine(
        (k) => !(k in Object.prototype) && !/^(token|password|secret|apiKey|credential|url)$/i.test(k),
      ),
      z.string().max(1000),
    ),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('condition'),
    field: id,
    operator: z.enum(['eq', 'neq', 'contains', 'gt', 'gte', 'lt', 'lte']),
    value: z.string().trim().max(160),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('decision'),
    thresholdCents: z.int().nonnegative().max(999999999999),
  }),
  z.strictObject({ ...base, kind: z.literal('approval'), ...form }),
  z.strictObject({ ...base, kind: z.literal('project') }),
  z.strictObject({ ...base, kind: z.literal('reject') }),
])
export type Step = z.infer<typeof step>
export type FormStep = Extract<Step, { fields: Field[] }>
export type ActionStep = Extract<Step, { kind: 'action' }>
export function isStart(n: Step): n is Extract<Step, { kind: 'start' | 'quote' }> {
  return n.kind === 'quote' || n.kind === 'start'
}
export const ports = {
  quote: ['next'],
  start: ['next'],
  task: ['next'],
  action: ['next'],
  condition: ['no', 'yes'],
  end: [],
  decision: ['otherwise', 'above'],
  approval: ['approve', 'reject'],
  project: [],
  reject: [],
} as const
const side = z.enum(['top', 'bottom'])
const link = z.strictObject({
  sourceSide: side.optional(),
  targetSide: side.optional(),
  from: id,
  port: z.enum(['next', 'above', 'otherwise', 'approve', 'reject', 'yes', 'no', 'error']),
  label: z.string().max(50).optional(),
  style: z.enum(['smoothstep', 'straight', 'default', 'step']).optional(),
  animated: z.boolean().optional(),
  to: id,
})
export type Link = z.infer<typeof link>
export const draft = z.strictObject({
  format: z.literal('flowminate'),
  version: z.literal(1),
  name: z.string().trim().min(1).max(80),
  nodes: z.array(step).max(80),
  edges: z.array(link).max(160),
})
export const definition = draft.extend({ nodes: draft.shape.nodes.min(2), edges: draft.shape.edges.min(1) })
export type Flow = z.infer<typeof definition>
const answers = z.record(z.string().max(64), z.union([z.string().max(1500), z.number()]))
const revision = z.int().min(1).max(2147483646)
export const draftInput = z.strictObject({
  processId: id,
  expected: revision,
  revision: z.uuid().nullable(),
  flow: draft,
})
export type DraftInput = z.infer<typeof draftInput>
const savedDraft = z.object({ revision: z.uuid(), baseVersion: revision, flow: draft })
export const publishInput = z.strictObject({
  draftRevision: z.uuid().nullable().optional(),
  expected: z.int().min(0).max(2147483646),
  flow: definition,
  processId: id.optional(),
})
export const submissionInput = z.strictObject({
  version: revision,
  requestId: z.uuid(),
  answers,
  processId: id.optional(),
})
export const archiveInput = z.strictObject({ processId: id, archived: z.boolean(), expected: revision })
export const decisionInput = z.strictObject({ stepId: id, decision: z.enum(['approve', 'reject']), answers })
export const runId = z.uuid()
const saved = z.object({
  id: runId,
  version: revision,
  stepId: id,
  status: z.enum(['pending', 'created', 'rejected', 'completed', 'processing']),
  quote: z.record(z.string(), z.string()),
  projectId: z.uuid().nullable(),
  updatedAt: z.iso.datetime(),
})
export const versionSchema = z.object({ version: revision, flow: definition, draft: savedDraft.optional() })
const summary = z.object({
  processId: id,
  name: z.string(),
  version: revision,
  archived: z.boolean(),
  count: z.number(),
  pending: z.number(),
})
const delivery = z.object({
  nodeId: id,
  action: id,
  state: z.enum(['queued', 'processing', 'delivered', 'simulated', 'failed']),
  message: z.string(),
  output: z.record(z.string(), z.string()).nullable().optional(),
})
export const schemas = {
  draftInput,
  draftSaved: z.object({ revision: z.uuid() }),
  catalog: z.array(summary),
  archive: archiveInput,
  archived: z.object({ archived: z.boolean() }),
  publish: publishInput,
  submit: submissionInput,
  review: decisionInput,
  run: saved,
  version: versionSchema,
  workItems: z.array(
    saved.extend({
      step,
      labels: z.record(z.string(), z.string()),
      processId: id,
      processName: z.string(),
      deliveries: z.array(delivery),
    }),
  ),
  error: z.object({ code: z.string(), message: z.string(), fieldId: z.string().optional() }),
}
export function apiSchema(key: keyof typeof schemas) {
  const { $schema, ...json } = z.toJSONSchema(schemas[key], { target: 'openapi-3.0', unrepresentable: 'any' })
  return json
}
export type Answers = Record<string, string>
export type Status = z.infer<typeof schemas.run>['status']
export type Submission = {
  id: string
  version: number
  stepId: string
  status: Status
  quote: Answers
  projectId: string | null
  updatedAt: string
}
export type Version = z.infer<typeof versionSchema>
export type WorkItem = z.infer<typeof schemas.workItems>[number]
export type Summary = z.infer<typeof summary>
export type Permission = 'read' | 'publish' | 'submit' | 'review' | 'dispatch'
export interface Principal {
  tenant: string
  user: string
  permissions: readonly Permission[]
}
export interface Store {
  catalog(actor: Principal): Promise<Summary[]>
  archive(
    actor: Principal,
    processId: string,
    archived: boolean,
    expected: number,
  ): Promise<{ archived: boolean }>
  saveDraft?(actor: Principal, input: DraftInput): Promise<{ revision: string }>
  active(actor: Principal, processId?: string, includeDraft?: boolean): Promise<Version | null>
  publish(
    actor: Principal,
    expected: number,
    flow: Flow,
    processId?: string,
    draftRevision?: string | null,
  ): Promise<Version>
  submit(
    actor: Principal,
    version: number,
    requestId: string,
    answers: unknown,
    processId?: string,
  ): Promise<Submission>
  review(
    actor: Principal,
    runId: string,
    stepId: string,
    decision: 'approve' | 'reject',
    answers: unknown,
  ): Promise<Submission>
  list(actor: Principal): Promise<WorkItem[]>
}
export class FlowError extends Error {
  constructor(
    public code:
      'invalid' | 'graph' | 'fields' | 'amount' | 'conflict' | 'missing' | 'unauthorized' | 'forbidden',
    public fieldId?: string,
  ) {
    super(code)
  }
}

export function checkFlow(input: unknown): Flow {
  const parsed = definition.safeParse(input)
  if (!parsed.success) throw new FlowError('invalid')
  const flow = parsed.data
  const nodes = new Map(flow.nodes.map((node) => [node.id, node]))
  const starts = flow.nodes.filter(isStart)
  if (
    nodes.size !== flow.nodes.length ||
    starts.length !== 1 ||
    !flow.nodes.some((n) => n.kind === 'project' || n.kind === 'end')
  )
    throw new FlowError('graph')
  for (const node of flow.nodes) {
    if (
      node.kind === 'decision' &&
      !starts[0]!.fields.some((f) => f.fieldId === 'amount' && f.required && f.type === 'number')
    )
      throw new FlowError('fields', node.id)
    if (node.kind === 'condition') {
      const source = starts[0]!.fields.find((f) => f.fieldId === node.field)
      if (
        !source ||
        (['gt', 'gte', 'lt', 'lte'].includes(node.operator) &&
          (source.type !== 'number' || !node.value || !Number.isFinite(Number(node.value))))
      )
        throw new FlowError('fields', node.id)
    }
    if (node.kind === 'action' && Object.keys(node.config).length > 20) throw new FlowError('fields', node.id)
    if ('fields' in node) {
      if (
        node.fields.some(
          (f) =>
            (f.gridColumn ?? 1) > (node.columns ?? 12) ||
            (['select', 'radio'].includes(f.type) && !f.options?.length) ||
            f.fieldId === 'prototype',
        )
      )
        throw new FlowError('fields', node.id)
      const keys = new Set(node.fields.map((f) => f.fieldId))
      if (keys.size !== node.fields.length) throw new FlowError('fields', node.id)
      if (node.kind === 'approval' && !node.fields.some((f) => f.fieldId === 'note' && f.type === 'textarea'))
        throw new FlowError('fields', node.id)
      if (
        node.kind === 'quote' &&
        (!node.fields.some((f) => f.fieldId === 'customer' && f.type === 'text' && f.required) ||
          !node.fields.some((f) => f.fieldId === 'amount' && f.type === 'number' && f.required))
      )
        throw new FlowError('fields', node.id)
    }
  }
  const seen = new Set<string>()
  const visiting = new Set<string>()
  function visit(key: string) {
    const node = nodes.get(key)
    if (!node || visiting.has(key)) throw new FlowError('graph', key)
    if (seen.has(key)) return
    visiting.add(key)
    const outgoing = flow.edges.filter((e) => e.from === key)
    const required = ports[node.kind]
    const normal = outgoing.filter((e) => e.port !== 'error')
    if (
      outgoing.length - normal.length > 1 ||
      normal.length !== required.length ||
      required.some((port) => !normal.some((e) => e.port === port))
    )
      throw new FlowError('graph', key)
    for (const edge of outgoing) visit(edge.to)
    visiting.delete(key)
    seen.add(key)
  }
  visit(starts[0]!.id)
  if (nodes.size !== seen.size || flow.edges.some((e) => !seen.has(e.from))) throw new FlowError('graph')
  const rejected = new Set<string>()
  function checkRejection(key: string) {
    if (rejected.has(key)) return
    const node = nodes.get(key)!
    if (!['task', 'action', 'reject'].includes(node.kind)) throw new FlowError('graph', key)
    rejected.add(key)
    for (const edge of flow.edges) if (edge.from === key) checkRejection(edge.to)
  }
  for (const edge of flow.edges) if (edge.port === 'reject') checkRejection(edge.to)
  return flow
}

export function cents(value: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw new FlowError('amount', 'amount')
  const [whole, part = ''] = value.split('.')
  return Number(whole) * 100 + Number(part.padEnd(2, '0'))
}

export function validateAnswers(node: Step, raw: unknown): Answers {
  if (!('fields' in node) || !raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new FlowError('fields')
  if (Object.keys(raw).some((key) => !node.fields.some((f) => f.fieldId === key)))
    throw new FlowError('fields')
  const result: Answers = {}
  for (const { fieldId, type, required } of node.fields) {
    let val = (raw as Record<string, unknown>)[fieldId] ?? ''
    if (type === 'checkbox') {
      if (typeof val !== 'boolean' && val !== '' && val !== 'true' && val !== 'false')
        throw new FlowError('fields', fieldId)
      val = val === true || val === 'true' ? 'true' : ''
    }
    if (typeof val !== 'string' && !(type === 'number' && typeof val === 'number'))
      throw new FlowError('fields', fieldId)
    const text = String(val).trim()
    if ((!text && required) || text.length > (type === 'textarea' ? 1500 : 160))
      throw new FlowError('fields', fieldId)
    if (text && (type === 'radio' || type === 'select')) {
      const options = node.fields.find((f) => f.fieldId === fieldId)?.options
      if (
        !options?.some((option) =>
          typeof option === 'string' ? option === text : !option.disabled && String(option.value) === text,
        )
      )
        throw new FlowError('fields', fieldId)
    }
    if (text && type === 'email' && !z.email().safeParse(text).success) throw new FlowError('fields', fieldId)
    if (text && type === 'url' && !z.url({ protocol: /^https?$/ }).safeParse(text).success)
      throw new FlowError('fields', fieldId)
    if (
      (node.kind === 'quote' || node.kind === 'start') &&
      fieldId === 'amount' &&
      type === 'number' &&
      (text || required)
    ) {
      if (!cents(text)) throw new FlowError('amount', fieldId)
    } else if (type === 'number' && text && !/^-?\d{1,15}(\.\d{1,8})?$/.test(text))
      throw new FlowError('fields', fieldId)
    if (text) result[fieldId] = text
  }
  return result
}

export function validateDecision(node: Step, raw: unknown, choice: 'approve' | 'reject') {
  if (node.kind === 'task' && choice !== 'approve') throw new FlowError('invalid')
  const result = validateAnswers(node, raw)
  if (choice === 'reject' && !result.note) throw new FlowError('fields', 'note')
  return result
}

export function conditionMatches(n: Extract<Step, { kind: 'condition' }>, answers: Answers) {
  const value = answers[n.field] ?? ''
  switch (n.operator) {
    case 'eq':
      return value === n.value
    case 'neq':
      return value !== n.value
    case 'contains':
      return value.includes(n.value)
    case 'gt':
      return value !== '' && Number(value) > Number(n.value)
    case 'gte':
      return value !== '' && Number(value) >= Number(n.value)
    case 'lt':
      return value !== '' && Number(value) < Number(n.value)
    case 'lte':
      return value !== '' && Number(value) <= Number(n.value)
  }
}
export function interpolate(text: string, data: Answers) {
  return text
    .replace(/\{\{([\w-]+(?:\.[\w-]+)?)\}\}/g, (_, k: string) => (Object.hasOwn(data, k) ? data[k]! : ''))
    .slice(0, 4000)
}
export function branchFor(node: Extract<Step, { kind: 'condition' | 'decision' }>, input: Answers) {
  if (node.kind === 'condition') return conditionMatches(node, input) ? 'yes' : 'no'
  return cents(input.amount!) > node.thresholdCents ? 'above' : 'otherwise'
}

export function advance(flow: Flow, quote: Answers, from: string, port: Link['port']) {
  const edge = flow.edges.find((e) => e.from === from && e.port === port)
  const target = flow.nodes.find((n) => n.id === edge?.to)
  if (!target || isStart(target)) throw new FlowError('graph')
  return enterStep(flow, quote, target, false, [from])
}

export function enterStep(flow: Flow, quote: Answers, first: Step, delivered = false, path: string[] = []) {
  let node = first
  for (let i = 0; i < flow.nodes.length; i++) {
    const stepId = node.id
    path.push(stepId)
    if (
      !(delivered && i === 0) &&
      (node.api || node.kind === 'action') &&
      flow.edges.some((e) => e.from === stepId && e.port === 'error')
    )
      return { stepId, status: 'processing' as const, path }
    if (node.kind === 'task' || node.kind === 'approval') return { stepId, status: 'pending' as const, path }
    if (node.kind === 'end') return { stepId, status: 'completed' as const, path }
    if (node.kind === 'project') return { stepId, status: 'created' as const, path }
    if (node.kind === 'reject') return { stepId, status: 'rejected' as const, path }
    const port = node.kind === 'condition' || node.kind === 'decision' ? branchFor(node, quote) : 'next'
    const edge = flow.edges.find((e) => e.from === stepId && e.port === port)
    const next = flow.nodes.find((n) => n.id === edge?.to)
    if (!next || isStart(next)) throw new FlowError('graph')
    node = next
  }
  throw new FlowError('graph')
}
