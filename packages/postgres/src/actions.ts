import type { Answers, ActionStep, Principal } from '@flowminate/core'
export interface ActionContext {
  actor: Principal
  runId: string
  nodeId: string
  config: Answers
  deliveryId: string
  data: Answers
}
export interface ServerAction {
  keys: readonly string[]
  execute: (input: ActionContext) => Promise<'delivered' | 'simulated'>
}
export type ServerActions = Record<string, ServerAction>
export function accepts(action: ServerAction | undefined, node: ActionStep) {
  return (
    !!action &&
    Object.keys(node.config).length === action.keys.length &&
    action.keys.every((k) => Object.hasOwn(node.config, k) && node.config[k]?.trim())
  )
}
export function botAction(
  provider: 'telegram' | 'bale',
  credentials: (tenant: string) => Promise<{ token: string; chatId: string }>,
  send: typeof fetch = fetch,
): ServerAction {
  const host = provider === 'telegram' ? 'api.telegram.org' : 'tapi.bale.ai'
  return {
    keys: ['message'],
    async execute({ actor, config }) {
      const { token, chatId } = await credentials(actor.tenant)
      if (!/^[\w:-]+$/.test(token) || !chatId || !config.message) throw Error('Invalid bot configuration')
      const response = await send('https://' + host + '/bot' + token + '/sendMessage', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: config.message }),
      })
      if (!response.ok || ((await response.json()) as { ok?: boolean }).ok !== true)
        throw Error('Message delivery failed')
      return 'delivered'
    },
  }
}
