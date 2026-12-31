import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { advance, checkFlow, validateAnswers, validateDecision } from '@flowminate/core'
import { botAction } from '@flowminate/postgres'
import { workflows, demoActions } from '../apps/demo/crm.mjs'
import { database } from '../apps/demo/database.mjs'

const input = { customer: 'Acme', phone: '555-0100', score: '69' }
test('CRM branches on typed input and round-trips layout without accepting executable settings', () => {
  const flow = checkFlow(JSON.parse(JSON.stringify(workflows.leads)))
  assert.equal(flow.nodes[0].fields[1].gridColumn, 6)
  assert.equal(advance(flow, input, 'contact', 'next').status, 'completed')
  assert.equal(advance(flow, { ...input, score: '70' }, 'contact', 'next').status, 'pending')
  assert.throws(() => validateAnswers(flow.nodes[0], { ...input, score: 'NaN' }))
  assert.throws(() =>
    validateDecision(
      flow.nodes.find((n) => n.kind === 'approval'),
      {},
      'reject',
    ),
  )
  for (const key of ['token', 'url', 'secret', 'apiKey', 'constructor']) {
    const bad = structuredClone(flow)
    bad.nodes.find((n) => n.kind === 'action').config[key] = 'bad'
    assert.throws(() => checkFlow(bad))
  }
  const cycle = structuredClone(flow)
  cycle.edges[0].to = 'contact'
  assert.throws(() => checkFlow(cycle))
  const orphan = structuredClone(flow)
  orphan.nodes[1].field = 'missing'
  assert.throws(() => checkFlow(orphan))
})
test('bot credentials and destinations are resolved on the host only', async () => {
  for (const provider of ['telegram', 'bale']) {
    const handler = botAction(
      provider,
      async (tenant) => {
        assert.equal(tenant, 'a')
        return { token: 'fake:123', chatId: 'demo' }
      },
      async (url, opts) => {
        assert.equal(new URL(url).hostname, provider === 'telegram' ? 'api.telegram.org' : 'tapi.bale.ai')
        assert.deepEqual(JSON.parse(opts.body), { chat_id: 'demo', text: 'sample' })
        return Response.json({ ok: true })
      },
    )
    assert.equal(
      await handler.execute({ actor: { tenant: 'a' }, config: { message: 'sample' } }),
      'delivered',
    )
  }
})
test('multiple tenant processes, concurrent delivery claims, archive and human tasks', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'flowminate-studio-'))
  const deliveries = []
  const db = await database(directory, {
    ...demoActions,
    telegram: {
      keys: ['message'],
      execute: async (ctx) => {
        deliveries.push(ctx)
        return 'simulated'
      },
    },
  })
  t.after(async () => {
    await db.close()
    await rm(directory, { recursive: true, force: true })
  })
  const { store } = db
  const a = { tenant: 'acme', user: 'staff', permissions: ['read', 'publish', 'review', 'submit'] }
  const worker = { ...a, permissions: ['dispatch'] }
  const b = { ...a, tenant: 'beta' }
  const lead = await store.publish(a, 0, workflows.leads, 'leads')
  const other = structuredClone(workflows.leads)
  other.nodes.find((n) => n.kind === 'action').action = 'notRegistered'
  await assert.rejects(store.publish(a, 0, other, 'other'), { code: 'invalid' })
  const onboarding = await store.publish(a, 0, workflows.onboarding, 'new')
  assert.equal((await store.catalog(a)).length, 2)
  assert.deepEqual(await store.catalog(b), [])
  await assert.rejects(store.submit(a, lead.version, randomUUID(), input, 'new'), { code: 'conflict' })
  const request = randomUUID()
  const submit = () => store.submit(a, lead.version, request, input, 'leads')
  const runs = await Promise.all([submit(), submit()])
  assert.equal(runs[0].id, runs[1].id)
  assert.equal(runs[0].status, 'completed')
  await assert.rejects(store.dispatch(a), { code: 'forbidden' })
  await store.dispatch({ ...worker, tenant: b.tenant })
  assert.equal(deliveries.length, 0)
  await Promise.all([store.dispatch(worker), store.dispatch(worker)])
  assert.equal(deliveries.length, 1)
  assert.match(deliveries[0].config.message, /Acme/)
  assert.equal((await store.list(a))[0].deliveries[0].state, 'simulated')
  await store.archive(a, 'leads', true, lead.version)
  await assert.rejects(store.submit(a, lead.version, randomUUID(), input, 'leads'), { code: 'conflict' })
  const r = await store.submit(
    a,
    onboarding.version,
    randomUUID(),
    { customer: 'Lee', phone: '555', email: 'test@example.com' },
    'new',
  )
  assert.equal(r.status, 'pending')
  assert.equal((await store.review(a, r.id, r.stepId, 'approve', { note: 'done' })).status, 'completed')
  await store.archive(a, 'leads', false, lead.version)
  const again = await store.submit(a, lead.version, randomUUID(), { ...input, score: '70' }, 'leads')
  assert.equal(again.status, 'pending')
  assert.equal((await store.catalog(a)).find((p) => p.processId === 'leads').count, 2)
  assert.deepEqual(await store.list(b), [])
})
test('rejection may collect additional information but cannot be rerouted to success', () => {
  const flow = structuredClone(workflows.leads)
  const edge = flow.edges.find((e) => e.port === 'reject')
  const reject = edge.to
  edge.to = 'reason'
  flow.nodes.push({
    id: 'reason',
    label: 'Follow up',
    kind: 'task',
    x: 0,
    y: 0,
    fields: [{ fieldId: 'note', label: 'Notes', type: 'textarea' }],
  })
  flow.edges.push({ from: 'reason', port: 'next', to: reject })
  checkFlow(flow)
  assert.equal(advance(flow, input, 'reason', 'next').status, 'rejected')
  flow.edges.at(-1).to = 'project'
  assert.throws(() => checkFlow(flow), { code: 'graph' })
})
