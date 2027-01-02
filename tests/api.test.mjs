import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { httpOperation } from '@flowminate/postgres'
import { checkFlow } from '@flowminate/core'
import { workflows, demoActions, demoApis } from '../apps/demo/crm.mjs'
import { database } from '../apps/demo/database.mjs'

test('guarded deliveries route once and defer all success effects until dispatch', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flowminate-routing-'))
  let fails = true
  const calls = []
  const db = await database(
    dir,
    {
      ...demoActions,
      telegram: {
        ...demoActions.telegram,
        async execute({ nodeId }) {
          calls.push(nodeId)
          if (fails) throw Error('unavailable')
          return 'simulated'
        },
      },
    },
    {
      ...demoApis,
      lookupCustomer: {
        ...demoApis.lookupCustomer,
        async execute(context) {
          if (context.inputs.name === 'Unavailable') throw Error('unavailable')
          return demoApis.lookupCustomer.execute(context)
        },
      },
    },
  )
  t.after(async () => {
    await db.close()
    await rm(dir, { recursive: true, force: true })
  })
  const actor = {
    tenant: 'org',
    user: 'test',
    permissions: ['publish', 'submit', 'dispatch', 'read', 'review'],
  }
  const flow = structuredClone(workflows.leads)
  flow.nodes[0].api = { operation: 'lookupCustomer', inputs: { name: '{{customer}}' } }
  flow.edges.find((e) => e.from === 'remind').to = 'project'
  flow.edges.push(
    { from: 'contact', port: 'error', to: 'wait' },
    { from: 'remind', port: 'error', to: 'assign' },
  )
  for (const edge of [
    { from: 'remind', port: 'error', to: 'wait' },
    { from: 'assign', port: 'error', to: 'score' },
    { from: 'lost', port: 'error', to: 'project' },
  ])
    assert.throws(() => checkFlow({ ...flow, edges: [...flow.edges, edge] }), { code: 'graph' })
  const { version } = await db.store.publish(actor, 0, flow)
  const submit = () =>
    db.store.submit(actor, version, crypto.randomUUID(), { customer: 'Acme', phone: '123', score: '50' })
  const first = await submit()
  assert.equal(first.status, 'processing')
  assert.equal(first.projectId, null)
  assert.equal(first.stepId, 'contact')
  await Promise.all([db.store.dispatch(actor), db.store.dispatch(actor)])
  const [failed] = await db.store.list(actor)
  assert.equal(failed.stepId, 'assign')
  assert.equal(failed.status, 'pending')
  assert.equal(failed.projectId, null)
  assert.equal(failed.deliveries.find((d) => d.nodeId === 'remind').state, 'failed')
  assert.equal(
    (await db.store.review(actor, first.id, 'assign', 'reject', { note: 'failed' })).status,
    'rejected',
  )
  fails = false
  const second = await submit()
  await db.store.dispatch(actor)
  const success = (await db.store.list(actor)).find((r) => r.id === second.id)
  assert.equal(success.status, 'created')
  assert.ok(success.projectId)
  const third = await db.store.submit(actor, version, crypto.randomUUID(), {
    customer: 'Unavailable',
    phone: '123',
    score: '50',
  })
  await db.store.dispatch(actor)
  const recovered = (await db.store.list(actor)).find((r) => r.id === third.id)
  assert.equal(recovered.stepId, 'wait')
  assert.equal(recovered.status, 'completed')
  assert.deepEqual(
    recovered.deliveries.map((d) => d.state),
    ['failed'],
  )
  assert.deepEqual(calls, ['remind', 'remind'])
})

test('host API outputs flow through ordered jobs and approved paths only', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flowminate-api-'))
  const requests = []
  const crm = httpOperation(
    {
      baseUrl: 'https://crm.invalid/v1',
      paths: ['contacts/update'],
      inputs: ['customerId'],
      outputs: ['receipt'],
    },
    async (url, options) => {
      requests.push([String(url), JSON.parse(options.body), options.redirect])
      return Response.json({ receipt: 'confirmed', privateValue: 'omitted' })
    },
  )
  const db = await database(dir, demoActions, { ...demoApis, crm })
  t.after(async () => {
    await db.close()
    await rm(dir, { recursive: true, force: true })
  })
  const actor = { tenant: 'org', user: 'test', permissions: ['publish', 'submit', 'dispatch', 'read'] }
  const flow = structuredClone(workflows.leads)
  flow.nodes[0].api = { operation: 'lookupCustomer', inputs: { name: '{{customer}}' } }
  flow.nodes[1].api = {
    operation: 'crm',
    path: 'contacts/update',
    inputs: { customerId: '{{contact.customerId}}' },
  }
  flow.nodes.find((n) => n.id === 'remind').config.message = 'Status {{score.receipt}}'
  for (const path of ['contacts/delete', '../other', 'https://example.org', '//other']) {
    const bad = structuredClone(flow)
    bad.nodes[1].api.path = path
    await assert.rejects(db.store.publish(actor, 0, bad), { code: 'invalid' })
  }
  const { version } = await db.store.publish(actor, 0, flow)
  const run = () =>
    db.store.submit(actor, version, crypto.randomUUID(), { customer: 'Acme', phone: '123', score: '50' })
  await run()
  await Promise.all([db.store.dispatch(actor), db.store.dispatch(actor)])
  assert.deepEqual(requests, [
    ['https://crm.invalid/v1/contacts/update', { customerId: 'demo-Acme' }, 'error'],
  ])
  const events = (await db.store.list(actor))[0].deliveries
  assert.equal(events.find((e) => e.nodeId === 'remind').message, 'Status confirmed')
  assert.deepEqual(events.find((e) => e.nodeId === 'score').output, { receipt: 'confirmed' })
  assert.equal((await db.store.list({ ...actor, tenant: 'other' })).length, 0)
})
