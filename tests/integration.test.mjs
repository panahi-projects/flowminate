import 'reflect-metadata'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { NestFactory } from '@nestjs/core'
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger'
import { FlowModule } from '@flowminate/nestjs'
import { database } from '../apps/demo/database.mjs'
import { sample } from '../apps/demo/sample.mjs'

test('HTTP contracts, tenant isolation and durable decisions on PostgreSQL', async (t) => {
  process.umask(0o077)
  const directory = await mkdtemp(join(tmpdir(), 'flowminate-test-'))
  let db, app
  const permissions = ['read', 'submit', 'review', 'publish']
  const users = new Map([
    ['a', { user: 'operator', tenant: 'alpha', permissions }],
    ['b', { user: 'operator', tenant: 'beta', permissions }],
    ['colleague', { user: 'other', tenant: 'alpha', permissions }],
    ['viewer', { user: 'reader', tenant: 'alpha', permissions: ['read'] }],
  ])
  async function start() {
    db = await database(directory)
    app = await NestFactory.create(
      FlowModule.register({
        store: db.store,
        authenticate: (req) => users.get(req.headers.authorization?.split(' ')[1]) ?? null,
      }),
      { logger: false, abortOnError: false },
    )
    await app.listen(0, '127.0.0.1')
  }
  async function stop() {
    try {
      await app?.close()
    } finally {
      await db?.close()
      app = null
      db = null
    }
  }
  t.after(async () => {
    await stop()
    await rm(directory, { recursive: true, force: true })
  })
  await start()
  await assert.rejects(database(directory), /already in use.*stop the running demo/i)
  const contract = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build())
  const operations = Object.entries(contract.paths).flatMap(([url, methods]) =>
    Object.entries(methods).map(([method, op]) => {
      assert.ok(op.security?.some((x) => 'bearer' in x))
      assert.ok(op.responses['200'].content['application/json'].schema)
      if (method === 'post') assert.ok(op.requestBody.content['application/json'].schema)
      return method + ' ' + url
    }),
  )
  assert.deepEqual(operations.sort(), [
    'get /flows/active',
    'get /flows/catalog',
    'get /flows/runs',
    'post /flows/archive',
    'post /flows/draft',
    'post /flows/publish',
    'post /flows/runs',
    'post /flows/runs/{id}/review',
  ])
  async function api(path, body, who = 'a', expected = 200, locale = 'en') {
    const response = await fetch((await app.getUrl()) + '/flows/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + who,
        'accept-language': locale,
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json()
    assert.equal(response.status, expected, JSON.stringify(data))
    return data
  }
  assert.equal((await api('active', null, 'unknown', 401)).code, 'unauthorized')
  const publish = { expected: 0, flow: sample }
  assert.match((await api('publish', publish, 'viewer', 403, 'en;q=0.1, fa-IR;q=0.9')).message, /اجازه/)
  assert.equal((await api('publish', publish, 'viewer', 403, 'de')).message, 'Permission denied.')
  assert.equal((await api('publish', publish)).version, 1)
  const draft = { processId: 'main', expected: 1, revision: null, flow: { ...sample, edges: [] } }
  await api('draft', draft, 'unknown', 401)
  await api('draft', draft, 'viewer', 403)
  await api('draft', draft, 'b', 409)
  const { revision } = await api('draft', draft)
  await api('draft', draft, 'a', 409)
  assert.equal((await api('active?includeDraft=true')).draft.revision, revision)
  assert.equal((await api('active?includeDraft=true', null, 'colleague')).draft, undefined)
  assert.equal((await api('active?includeDraft=true', null, 'viewer')).draft, undefined)
  await api('publish', { ...publish, expected: 1, draftRevision: randomUUID() }, 'a', 409)
  await api('publish', publish, 'a', 409)
  await api('publish', { expected: 1, flow: { ...sample, edges: [] } }, 'a', 400)
  await api('active', null, 'b', 404)
  const create = (amount) => ({
    version: 1,
    requestId: randomUUID(),
    answers: { customer: 'شرکت نمونه', amount },
  })
  await api('runs', create(5000), 'viewer', 403)
  await api('runs', { ...create(5000), tenant: 'other' }, 'a', 400)
  await api('runs', create('0.001'), 'a', 400)
  const low = create('5000.00')
  const [first, again] = await Promise.all([api('runs', low), api('runs', low)])
  assert.equal(first.status, 'created')
  assert.ok(first.projectId)
  assert.equal(first.projectId, again.projectId)
  await api('runs', { ...low, answers: { customer: 'changed', amount: 5 } }, 'a', 409)
  const high = await api('runs', create('5000.01'))
  const other = await api('runs', create('6000'))
  assert.equal(high.status, 'pending')
  const path = (id) => 'runs/' + id + '/review'
  const approve = { stepId: 'manager', decision: 'approve', answers: { note: 'approved' } }
  const reject = { ...approve, decision: 'reject', answers: { note: 'over budget' } }
  await api(path(high.id), { ...reject, answers: {} }, 'a', 400)
  await api(path(high.id), approve, 'b', 404)
  await api(path(high.id), approve, 'viewer', 403)
  await api(path(high.id), { ...approve, answers: { extra: true } }, 'a', 400)
  assert.deepEqual(await api('runs', null, 'b'), [])
  const v2 = structuredClone(sample)
  v2.nodes[1].thresholdCents = 900000
  v2.nodes[2].fields[0].label = 'نسخهٔ دوم'
  await api('publish', { expected: 1, flow: v2 })
  await stop()
  await start()
  assert.equal((await api('active')).version, 2)
  const after = await api('runs')
  assert.equal(after.find((row) => row.id === high.id).step.fields[0].label, 'یادداشت مدیر')
  assert.equal((await api('runs', { ...create(6000), version: 2 })).status, 'created')
  const [a, b] = await Promise.all([api(path(high.id), approve), api(path(high.id), approve)])
  assert.ok(a.projectId)
  assert.equal(a.projectId, b.projectId)
  assert.equal(a.version, 1)
  await api(path(high.id), reject, 'a', 409)
  const rejected = await api(path(other.id), reject)
  assert.equal(rejected.status, 'rejected')
  assert.equal(rejected.projectId, null)
  assert.equal((await db.pool.query('SELECT * FROM flowminate.runs')).rowCount, 0)
  const client = await db.pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SELECT set_config('flowminate.tenant','alpha',true)")
    assert.equal((await client.query('SELECT * FROM flowminate.projects')).rowCount, 3)
    assert.equal((await client.query('SELECT * FROM flowminate.reviews')).rowCount, 2)
    await client.query('ROLLBACK')
  } finally {
    client.release()
  }
})
