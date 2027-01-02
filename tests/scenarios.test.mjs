import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFlow, validateAnswers, validateDecision } from '@flowminate/core'
import { sample } from '../apps/demo/sample.mjs'
import { workflows } from '../apps/demo/crm.mjs'
import { scenarios, simulate } from '../packages/react/dist/scenarios.js'

test('each full path gets its own valid intake, approval and error outcomes', () => {
  const flow = structuredClone(sample)
  flow.edges.push({ from: 'limit', port: 'error', to: 'decline' })
  const plan = scenarios(checkFlow(flow))
  assert.equal(plan.count, 4n)
  const paths = new Set()
  for (let i = 0n; i < plan.count; i++) {
    const frames = plan.at(i, true)
    const input = validateAnswers(flow.nodes[0], frames[0].answers)
    paths.add(
      frames
        .slice(1)
        .map((f) => f.via)
        .join('/'),
    )
    assert.ok(frames.every((f) => !f.changes.forced))
    if (frames[2].node === 'manager') {
      assert.ok(Number(input.amount) > 5000)
      validateDecision(flow.nodes[2], frames[2].answers, frames[2].choice)
    } else if (frames[2].node === 'create') assert.ok(Number(input.amount) <= 5000)
    else assert.equal(frames[1].changes.status, 'failed')
  }
  assert.equal(paths.size, 4)
  assert.equal(
    simulate(flow, { customer: 'Test', amount: '8000' }, { manager: 'reject' }).at(-1).node,
    'decline',
  )
})

test('rejoined conditions keep both prefixes and flag contradictory branches', () => {
  const flow = structuredClone(workflows.leads)
  flow.nodes.push({ ...flow.nodes[1], id: 'repeat' })
  flow.edges.find((e) => e.port === 'no').to = 'repeat'
  flow.edges.push({ from: 'repeat', port: 'yes', to: 'assign' }, { from: 'repeat', port: 'no', to: 'remind' })
  const plan = scenarios(checkFlow(flow))
  assert.equal(plan.count, 5n)
  const frames = Array.from({ length: 5 }, (_, i) => plan.at(BigInt(i), false))
  assert.equal(frames.filter((path) => path.some((f) => f.changes.forced)).length, 2)
  assert.equal(frames.at(-1).at(-1).node, 'wait')
})

test('large branching graphs can jump straight to the last path', () => {
  const flow = structuredClone(sample)
  const [start, decision, , end] = flow.nodes
  flow.nodes = [start, end]
  flow.edges = [{ from: start.id, port: 'next', to: 'd0' }]
  for (let i = 0; i < 60; i++) {
    const id = 'd' + i
    flow.nodes.push({ ...decision, id })
    for (const port of ['above', 'otherwise'])
      flow.edges.push({ from: id, port, to: i === 59 ? end.id : 'd' + (i + 1) })
  }
  const plan = scenarios(checkFlow(flow))
  assert.equal(plan.count, 2n ** 60n)
  assert.equal(plan.at(plan.count - 1n, true).at(-1).via, 'd59:otherwise')
})
