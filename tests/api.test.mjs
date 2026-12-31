import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { httpOperation } from '@flowminate/postgres'
import { workflows, demoActions, demoApis } from '../apps/demo/crm.mjs'
import { database } from '../apps/demo/database.mjs'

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
