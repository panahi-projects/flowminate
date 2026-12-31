import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, checkFlow, validateAnswers } from '@flowminate/core'
import { sample } from '../apps/demo/sample.mjs'

test('portable quote definition follows strict decimal boundary', () => {
  const flow = checkFlow(JSON.parse(JSON.stringify(sample)))
  assert.deepEqual(flow, sample)
  const simulate = (amount) =>
    advance(flow, validateAnswers(flow.nodes[0], { customer: ' A ', amount }), 'intake', 'next')
  assert.equal(simulate('5000.00').status, 'created')
  assert.equal(simulate('5000.01').status, 'pending')
  assert.equal(simulate(1).status, 'created')
  for (const val of ['', '0', '5.009', '1e2', '-1', 'abc', false, null, {}, []])
    assert.throws(() => simulate(val))
  assert.throws(() => validateAnswers(flow.nodes[0], { customer: 'Test', amount: 12, status: 'created' }))
})

test('rejects invalid graphs, data bindings and unsafe form definitions', () => {
  for (const change of [
    (doc) => doc.edges.pop(),
    (doc) => (doc.edges[0].to = 'not-a-node'),
    (doc) => (doc.edges[1].to = 'limit'),
    (doc) => (doc.edges[4].to = 'create'),
    (doc) => doc.nodes.push(doc.nodes[0]),
    (doc) => doc.nodes.push({ id: 'extra', kind: 'reject', x: 0, y: 0, label: 'extra' }),
    (doc) => (doc.nodes[0].fields[0].required = false),
    (doc) => (doc.nodes[0].fields[0].dynamicOptions = { url: 'https://example.com' }),
    (doc) => (doc.nodes[0].fields[2].fieldId = 'constructor'),
    (doc) => (doc.nodes[1].thresholdCents = -1),
    (doc) => (doc.version = 2),
  ]) {
    const flow = structuredClone(sample)
    change(flow)
    assert.throws(() => checkFlow(flow))
  }
})
