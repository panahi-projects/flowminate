import {
  branchFor,
  interpolate,
  isStart,
  ports,
  validateAnswers,
  validateDecision,
  type Answers,
  type Field,
  type Flow,
  type FormStep,
  type Link,
  type Step,
} from '@flowminate/core'

type Choice = 'approve' | 'reject'
type Branch = Extract<Step, { kind: 'condition' | 'decision' }>
type Rule = { node: Branch; port: Link['port'] }
type Route = Map<string, Link['port']>
export type Frame = {
  node: string
  via?: string
  answers?: Answers
  choice?: Choice
  changes: Record<string, unknown>
}

function options(field: Field) {
  return (field.options ?? [])
    .flatMap((v) => (typeof v === 'string' ? [v] : v.disabled ? [] : [String(v.value)]))
    .filter((v) => v.trim())
}

function sample(f: Field, rtl: boolean) {
  switch (f.type) {
    case 'radio':
    case 'select':
      return options(f)[0] ?? ''
    case 'number':
      return f.fieldId === 'amount' ? '6850' : '85'
    case 'email':
      return 'demo@example.com'
    case 'url':
      return 'https://example.com'
    case 'tel':
      return '09120000000'
    case 'checkbox':
      return 'true'
    case 'textarea':
      return rtl ? 'اطلاعات نمونه بررسی شد.' : 'Sample details reviewed.'
    default:
      return rtl ? 'شرکت آفتاب' : 'Acme'
  }
}

export function samples(node: FormStep, rtl: boolean) {
  return Object.fromEntries(node.fields.map((f) => [f.fieldId, sample(f, rtl)])) as Answers
}

function candidates(field: Field, rules: Rule[], initial: string) {
  const values = new Set([initial, ...options(field)])
  if (!field.required) values.add('')
  const parts: string[] = []
  for (const { node, port } of rules) {
    const value = node.kind === 'condition' ? node.value : String(node.thresholdCents / 100)
    values.add(value)
    if (node.kind === 'condition' && node.operator === 'contains' && port === 'yes') parts.push(value)
    if (field.type === 'number' && Number.isFinite(Number(value))) {
      const n = Number(value)
      for (const delta of [0, -1, 1, -0.01, 0.01, -1e-8, 1e-8])
        values.add((n + delta).toFixed(8).replace(/\.?0+$/, ''))
    }
  }
  if (field.type === 'number') values.add('0.01').add('1').add('0')
  if (field.type === 'email') values.add('other@example.org')
  if (field.type === 'url') values.add('https://example.org')
  values.add(parts.join('')).add(parts.join(' ')).add('Test').add('Sample')
  return values
}

function intake(flow: Flow, route: Route, rtl: boolean) {
  const start = flow.nodes.find(isStart)!
  const values = samples(start, rtl)
  const constraints = new Map<string, Rule[]>()
  for (const node of flow.nodes) {
    const port = route.get(node.id)
    if (!port || port === 'error' || (node.kind !== 'condition' && node.kind !== 'decision')) continue
    const name = node.kind === 'condition' ? node.field : 'amount'
    const rules = constraints.get(name) ?? []
    rules.push({ node, port })
    constraints.set(name, rules)
  }
  for (const field of start.fields) {
    const key = field.fieldId
    const rules = constraints.get(key)
    if (!rules) continue
    for (const value of candidates(field, rules, values[key]!)) {
      let input: Answers
      try {
        input = validateAnswers({ ...start, fields: [field] }, { [key]: value })
      } catch {
        continue
      }
      if (rules.every(({ node, port }) => branchFor(node, input) === port)) {
        values[key] = value
        break
      }
    }
  }
  return values
}

// Count suffixes once. A route number selects a path without expanding the whole graph.
export function scenarios(flow: Flow) {
  const start = flow.nodes.find(isStart)!
  const counts = new Map<string, bigint>()
  const outgoing = new Map<string, Link[]>()
  function count(node: Step): bigint {
    const known = counts.get(node.id)
    if (known !== undefined) return known
    const edges = flow.edges
      .filter((e) => e.from === node.id)
      .sort((a, b) => Number(a.port === 'error') - Number(b.port === 'error'))
    outgoing.set(node.id, edges)
    let total = ports[node.kind].length ? 0n : 1n
    for (const edge of edges) total += count(flow.nodes.find((n) => n.id === edge.to)!)
    counts.set(node.id, total)
    return total
  }
  const total = count(start)
  function at(rank: bigint, rtl: boolean) {
    if (rank < 0n || rank >= total) throw new RangeError('Invalid path number')
    const route: Route = new Map()
    let node: Step = start
    while (true) {
      if (!ports[node.kind].length) {
        if (rank === 0n) break
        rank--
      }
      const edge: Link = outgoing.get(node.id)!.find((e) => {
        const size = counts.get(e.to)!
        if (rank < size) return true
        rank -= size
        return false
      })!
      route.set(node.id, edge.port)
      node = flow.nodes.find((n) => n.id === edge.to)!
    }
    return simulate(flow, intake(flow, route, rtl), {}, rtl, route)
  }
  return { count: total, at }
}

export function simulate(
  flow: Flow,
  values: Answers,
  choices: Record<string, Choice>,
  rtl = false,
  route: Route = new Map(),
) {
  let node: Step = flow.nodes.find(isStart)!
  const input = validateAnswers(node, values)
  let data = input
  const frames: Frame[] = []
  let via: string | undefined
  for (let i = 0; i < flow.nodes.length; i++) {
    const changes: Frame['changes'] = {}
    const frame: Frame = { node: node.id, via, changes }
    frames.push(frame)
    const planned = route.get(node.id)
    let port: Link['port'] | undefined = planned
    if (node.api) changes.api = { ...node.api, simulated: true }
    if (isStart(node)) {
      frame.answers = input
      changes.input = input
      changes.status = 'started'
      port ??= 'next'
    }
    if (planned === 'error') {
      if (node.kind === 'task' || node.kind === 'approval') {
        frame.answers = validateDecision(node, samples(node, rtl), 'approve')
        changes.answers = frame.answers
      }
      changes.status = 'failed'
      changes.branch = 'error'
    } else if (node.kind === 'condition' || node.kind === 'decision') {
      const actual = branchFor(node, input)
      port ??= actual
      const key = node.kind === 'condition' ? node.field : 'amount'
      changes[key] = input[key] ?? ''
      changes.branch = port
      if (port !== actual) changes.forced = true
    } else if (node.kind === 'approval' || node.kind === 'task') {
      const decision = planned ?? choices[node.id]
      frame.choice = node.kind === 'approval' && decision === 'reject' ? 'reject' : 'approve'
      frame.answers = validateDecision(node, samples(node, rtl), frame.choice)
      changes.answers = frame.answers
      data = { ...frame.answers, ...input }
      changes.decision = node.kind === 'task' ? 'complete' : frame.choice
      port = node.kind === 'task' ? 'next' : frame.choice
    } else if (node.kind === 'action') {
      changes.action = node.action
      changes.simulated = Object.fromEntries(
        Object.entries(node.config).map(([k, v]) => [k, interpolate(v, data)]),
      )
      port = 'next'
    } else if (!isStart(node)) {
      changes.status = node.kind === 'project' ? 'created' : node.kind === 'end' ? 'completed' : 'rejected'
      if (node.kind === 'project') changes.project = 'demo-001'
    }
    if (!port) break
    via = node.id + ':' + port
    const edge = flow.edges.find((e) => e.from === node.id && e.port === port)!
    node = flow.nodes.find((n) => n.id === edge.to)!
  }
  return frames
}
