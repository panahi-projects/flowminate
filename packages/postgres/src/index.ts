import { apiMigration, operationFor, callApi, resolveInputs, type ServerApis } from './api.js'
export * from './api.js'
import { draftInput, type DraftInput } from '@flowminate/core'
import { draftMigration } from './drafts.js'
export { draftMigration }
import { randomUUID } from 'node:crypto'
import { isStart, type Answers, type Summary, type WorkItem } from '@flowminate/core'
import { accepts, type ServerActions } from './actions.js'
import { studioMigration } from './studio.js'
export * from './actions.js'
export { studioMigration } from './studio.js'
import type { Pool, PoolClient } from 'pg'
import { advance, enterStep, checkFlow, FlowError, validateAnswers, validateDecision } from '@flowminate/core'
import type { Flow, Principal, Store, Submission, Version } from '@flowminate/core'

const tables = ['versions', 'runs', 'reviews', 'projects'] as const
export const routingMigration = `
ALTER TABLE flowminate.runs DROP CONSTRAINT runs_status_check,
  ADD CONSTRAINT runs_routing_status_check CHECK(status IN ('pending','created','rejected','completed','processing'));`

export const migration = `
CREATE SCHEMA flowminate;
CREATE TABLE flowminate.versions (
  tenant text NOT NULL, version integer NOT NULL, flow jsonb NOT NULL,
  author text NOT NULL, published_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant,version)
);
CREATE TABLE flowminate.runs (
  tenant text NOT NULL, id uuid NOT NULL, version integer NOT NULL, step_id text NOT NULL,
  status text NOT NULL CHECK(status IN ('pending','created','rejected')),
  submitted_by text NOT NULL, quote jsonb NOT NULL, request_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant,id), UNIQUE (tenant,submitted_by,request_id),
  FOREIGN KEY (tenant,version) REFERENCES flowminate.versions
);
CREATE INDEX runs_recent ON flowminate.runs (tenant, updated_at DESC, id);
CREATE TABLE flowminate.reviews (
  tenant text NOT NULL, run_id uuid NOT NULL, step_id text NOT NULL,
  reviewer text NOT NULL, decision text NOT NULL CHECK(decision IN ('approve','reject')),
  answers jsonb NOT NULL, reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant,run_id,step_id), FOREIGN KEY (tenant,run_id) REFERENCES flowminate.runs
);
CREATE TABLE flowminate.projects (
  tenant text NOT NULL, id uuid NOT NULL, run_id uuid NOT NULL, name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant,id), UNIQUE (tenant,run_id), FOREIGN KEY (tenant,run_id) REFERENCES flowminate.runs
);
${tables
  .map(
    (table) => `
ALTER TABLE flowminate.${table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE flowminate.${table} FORCE ROW LEVEL SECURITY;
CREATE POLICY by_tenant ON flowminate.${table}
  USING (tenant=current_setting('flowminate.tenant',true))
  WITH CHECK (tenant=current_setting('flowminate.tenant',true));`,
  )
  .join('\n')}
${studioMigration}
${draftMigration}
${apiMigration}
${routingMigration}`

const readRun = `SELECT r.id,r.version,r.step_id AS "stepId",r.status,r.quote,
  r.updated_at AS "updatedAt", p.id AS "projectId",v.flow
  FROM flowminate.runs r
  JOIN flowminate.versions v USING (tenant,version)
  LEFT JOIN flowminate.projects p ON p.tenant=r.tenant AND p.run_id=r.id
  WHERE r.tenant=$1`

type Row = Omit<Submission, 'updatedAt'> & { updatedAt: Date; flow: Flow }
function result(row: Row): Submission {
  const { flow, updatedAt, ...rest } = row
  return { ...rest, updatedAt: updatedAt.toISOString() }
}

export class PostgresStore implements Store {
  constructor(
    private pool: Pool,
    private actions: ServerActions = {},
    private apis: ServerApis = {},
  ) {}

  private async within<T>(actor: Principal, work: (db: PoolClient) => Promise<T>) {
    const db = await this.pool.connect()
    try {
      await db.query('BEGIN')
      await db.query("SELECT set_config('flowminate.tenant',$1,true),set_config('flowminate.user',$2,true)", [
        actor.tenant,
        actor.user,
      ])
      const value = await work(db)
      await db.query('COMMIT')
      return value
    } catch (error) {
      await db.query('ROLLBACK')
      throw error
    } finally {
      db.release()
    }
  }

  private async latest(db: PoolClient, tenant: string, processId: string) {
    const rows = await db.query<Version>(
      'SELECT version,flow FROM flowminate.versions WHERE tenant=$1 AND process_id=$2 ORDER BY version DESC LIMIT 1',
      [tenant, processId],
    )
    return rows.rows[0] ?? null
  }

  active(actor: Principal, processId = 'main', includeDraft = false) {
    return this.within(actor, async (db) => {
      const latest = await this.latest(db, actor.tenant, processId)
      if (latest && includeDraft && actor.permissions.includes('publish')) {
        latest.draft = (
          await db.query(
            'SELECT revision,base_version AS "baseVersion",flow FROM flowminate.drafts WHERE tenant=$1 AND owner_id=$2 AND process_id=$3',
            [actor.tenant, actor.user, processId],
          )
        ).rows[0]
      }
      return latest
    })
  }
  async saveDraft(actor: Principal, input: DraftInput) {
    if (!actor.permissions.includes('publish')) throw new FlowError('forbidden')
    const { expected, processId, flow, revision } = draftInput.parse(input)
    return this.within(actor, async (db) => {
      if (
        (await this.lock(db, actor.tenant, processId)) ||
        (await this.latest(db, actor.tenant, processId))?.version !== expected
      )
        throw new FlowError('conflict')
      const next = randomUUID()
      const result = await db.query(
        revision
          ? 'UPDATE flowminate.drafts SET flow=$4,revision=$5,base_version=$6 WHERE tenant=$1 AND owner_id=$2 AND process_id=$3 AND revision=$7'
          : 'INSERT INTO flowminate.drafts (tenant,owner_id,process_id,flow,revision,base_version) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
        [actor.tenant, actor.user, processId, flow, next, expected, ...(revision ? [revision] : [])],
      )
      if (!result.rowCount) throw new FlowError('conflict')
      return { revision: next }
    })
  }

  catalog(actor: Principal) {
    return this.within(
      actor,
      async (db) =>
        (
          await db.query<Summary>(
            `
      WITH latest AS (SELECT DISTINCT ON (process_id) process_id,version,flow->>'name' name
        FROM flowminate.versions WHERE tenant=$1 ORDER BY process_id,version DESC),
      stats AS (SELECT v.process_id,count(*)::int total,count(*) FILTER (WHERE status='pending')::int pending
        FROM flowminate.runs r JOIN flowminate.versions v USING(tenant,version) WHERE tenant=$1 GROUP BY v.process_id)
      SELECT l.process_id "processId",l.version,l.name,coalesce(p.archived,false) archived,
        coalesce(s.total,0) count,coalesce(s.pending,0) pending FROM latest l
        LEFT JOIN stats s USING (process_id) LEFT JOIN flowminate.processes p ON p.id=l.process_id AND p.tenant=$1
        ORDER BY l.version DESC LIMIT 200`,
            [actor.tenant],
          )
        ).rows,
    )
  }

  private async lock(db: PoolClient, tenant: string, processId: string) {
    await db.query('INSERT INTO flowminate.processes(tenant,id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
      tenant,
      processId,
    ])
    return (
      await db.query('SELECT archived FROM flowminate.processes WHERE tenant=$1 AND id=$2 FOR UPDATE', [
        tenant,
        processId,
      ])
    ).rows[0].archived
  }

  archive(actor: Principal, processId: string, archived: boolean, expected: number) {
    return this.within(actor, async (db) => {
      await this.lock(db, actor.tenant, processId)
      if ((await this.latest(db, actor.tenant, processId))?.version !== expected)
        throw new FlowError('conflict')
      await db.query('UPDATE flowminate.processes SET archived=$3 WHERE tenant=$1 AND id=$2', [
        actor.tenant,
        processId,
        archived,
      ])
      return { archived }
    })
  }

  publish(
    actor: Principal,
    expected: number,
    input: Flow,
    processId = 'main',
    draftRevision?: string | null,
  ) {
    return this.within(actor, async (db) => {
      const flow = checkFlow(input)
      for (const node of flow.nodes) {
        if (node.api) operationFor(this.apis, node.api)
        if (node.kind === 'action' && node.action === 'api') {
          if (!node.api || Object.keys(node.config).length) throw new FlowError('invalid', node.id)
          continue
        }
        if (
          node.kind === 'action' &&
          (!Object.hasOwn(this.actions, node.action) || !accepts(this.actions[node.action], node))
        )
          throw new FlowError('invalid', node.id)
      }
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['flowminate:' + actor.tenant])
      if (await this.lock(db, actor.tenant, processId)) throw new FlowError('conflict')
      if (((await this.latest(db, actor.tenant, processId))?.version ?? 0) !== expected)
        throw new FlowError('conflict')
      if (draftRevision !== undefined) {
        const params = [actor.tenant, actor.user, processId]
        const current = (
          await db.query(
            'SELECT revision FROM flowminate.drafts WHERE tenant=$1 AND owner_id=$2 AND process_id=$3',
            params,
          )
        ).rows[0]
        if ((current?.revision ?? null) !== draftRevision) throw new FlowError('conflict')
        if (current)
          await db.query(
            'DELETE FROM flowminate.drafts WHERE tenant=$1 AND owner_id=$2 AND process_id=$3',
            params,
          )
      }
      const version: number = (
        await db.query(
          'SELECT coalesce(max(version),0)+1 AS value FROM flowminate.versions WHERE tenant=$1',
          [actor.tenant],
        )
      ).rows[0].value
      const saved = await db.query(
        `INSERT INTO flowminate.versions(tenant,version,flow,author,process_id)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [actor.tenant, version, flow, actor.user, processId],
      )
      if (!saved.rowCount) throw new FlowError('conflict')
      return { version, flow }
    })
  }

  private async finish(db: PoolClient, tenant: string, id: string) {
    await db.query(
      `INSERT INTO flowminate.projects(tenant,id,run_id,name)
      SELECT tenant,$3,id,coalesce(quote->>'customer',id::text) FROM flowminate.runs
      WHERE tenant=$1 AND id=$2 AND status='created' ON CONFLICT (tenant,run_id) DO NOTHING`,
      [tenant, id, randomUUID()],
    )
    return result((await db.query<Row>(readRun + ' AND r.id=$2', [tenant, id])).rows[0]!)
  }

  private async enqueue(
    db: PoolClient,
    actor: Principal,
    runId: string,
    flow: Flow,
    path: string[],
    data: Answers,
  ) {
    for (const nodeId of path) {
      const node = flow.nodes.find((n) => n.id === nodeId)
      if (!node) continue
      const action = node.kind === 'action' ? node.action : 'api'
      if (action === 'api' && !node.api) continue
      const config = node.kind === 'action' ? node.config : {}
      await db.query(
        'INSERT INTO flowminate.deliveries(tenant,run_id,node_id,action,data,config,api) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [actor.tenant, runId, node.id, action, data, config, node.api ?? null],
      )
    }
  }

  private async resume(
    db: PoolClient,
    actor: Principal,
    row: Row,
    next: ReturnType<typeof advance>,
    data: Answers,
  ) {
    await this.enqueue(db, actor, row.id, row.flow, next.path.slice(1), data)
    await db.query(
      `UPDATE flowminate.runs SET step_id=$3,status=$4,updated_at=now()
      WHERE tenant=$1 AND id=$2`,
      [actor.tenant, row.id, next.stepId, next.status],
    )
    return this.finish(db, actor.tenant, row.id)
  }

  async dispatch(actor: Principal, limit = 20) {
    if (!actor.permissions.includes('dispatch')) throw new FlowError('forbidden')
    let processed = 0
    while (processed < Math.min(limit, 100)) {
      const item = await this.within(
        actor,
        async (db) =>
          (
            await db.query(
              `
        WITH item AS (SELECT tenant,run_id,node_id FROM flowminate.deliveries q WHERE tenant=$1 AND state='queued'
          AND NOT EXISTS(SELECT 1 FROM flowminate.deliveries prior WHERE prior.tenant=q.tenant AND prior.run_id=q.run_id AND prior.sequence_no<q.sequence_no AND prior.state IN ('queued','processing'))
          ORDER BY sequence_no LIMIT 1 FOR UPDATE SKIP LOCKED)
        UPDATE flowminate.deliveries d SET state='processing' FROM item i
          WHERE (d.tenant,d.run_id,d.node_id)=(i.tenant,i.run_id,i.node_id) RETURNING d.*`,
              [actor.tenant],
            )
          ).rows[0],
      )
      if (!item) break
      const { run_id: runId, node_id: nodeId, action, api } = item
      const data = { ...item.data }
      const deliveryId = runId + ':' + nodeId
      let state = 'failed'
      let output: Answers | null = null
      let config = item.config
      try {
        if (api || JSON.stringify(config).includes('{{')) {
          const prior = await this.within(actor, (db) =>
            db.query(
              'SELECT node_id,output FROM flowminate.deliveries WHERE tenant=$1 AND run_id=$2 AND output IS NOT NULL AND sequence_no<$3',
              [actor.tenant, runId, item.sequence_no],
            ),
          )
          for (const row of prior.rows)
            for (const [key, value] of Object.entries(row.output)) data[row.node_id + '.' + key] = value
        }
        if (api) {
          const result = await callApi(this.apis, api, actor, deliveryId + ':api', data)
          output = result.output
          state = result.state
          for (const [key, value] of Object.entries(output)) data[nodeId + '.' + key] = value
        }
        if (action !== 'api') {
          const handler = this.actions[action]
          if (!Object.hasOwn(this.actions, action) || !handler) throw new FlowError('invalid')
          config = resolveInputs(config, data)
          state = await handler.execute({
            actor,
            runId,
            nodeId,
            config,
            data,
            deliveryId,
          })
        }
      } catch {
        state = 'failed'
      }
      await this.within(actor, async (db) => {
        await db.query(
          `UPDATE flowminate.deliveries SET state=$4,output=$5,config=$6
        WHERE tenant=$1 AND run_id=$2 AND node_id=$3`,
          [actor.tenant, runId, nodeId, state, state === 'failed' ? null : output, config],
        )
        const row = (await db.query<Row>(
          readRun + " AND r.id=$2 AND r.step_id=$3 AND r.status='processing' FOR UPDATE OF r",
          [actor.tenant, runId, nodeId],
        )).rows[0]
        if (!row) return
        const node = row.flow.nodes.find((n) => n.id === nodeId)!
        const next = state === 'failed'
          ? advance(row.flow, row.quote, nodeId, 'error')
          : enterStep(row.flow, row.quote, node, true)
        await this.resume(db, actor, row, next, item.data)
      })
      processed++
    }
    return processed
  }

  submit(actor: Principal, version: number, requestId: string, answers: unknown, processId = 'main') {
    return this.within(actor, async (db) => {
      if (await this.lock(db, actor.tenant, processId)) throw new FlowError('conflict')
      const current = await this.latest(db, actor.tenant, processId)
      if (!current || current.version !== version) throw new FlowError('conflict')
      const start = current.flow.nodes.find(isStart)!
      const quote = validateAnswers(start, answers)
      const { status, stepId, path } = enterStep(current.flow, quote, start)
      const saved = await db.query<{ id: string }>(
        `INSERT INTO flowminate.runs
        (tenant,id,version,step_id,status,submitted_by,quote,request_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (tenant,submitted_by,request_id) DO NOTHING RETURNING id`,
        [actor.tenant, randomUUID(), version, stepId, status, actor.user, quote, requestId],
      )
      if (!saved.rowCount) {
        const previous = await db.query<Row>(
          readRun +
            ` AND r.submitted_by=$2 AND r.request_id=$3
          AND r.version=$4 AND r.quote=$5::jsonb`,
          [actor.tenant, actor.user, requestId, version, quote],
        )
        if (!previous.rows[0]) throw new FlowError('conflict')
        return result(previous.rows[0])
      }
      await this.enqueue(db, actor, saved.rows[0]!.id, current.flow, path, quote)
      return this.finish(db, actor.tenant, saved.rows[0]!.id)
    })
  }

  review(actor: Principal, id: string, stepId: string, decision: 'approve' | 'reject', answers: unknown) {
    return this.within(actor, async (db) => {
      const row = (await db.query<Row>(readRun + ' AND r.id=$2 FOR UPDATE OF r', [actor.tenant, id])).rows[0]
      if (!row) throw new FlowError('missing')
      const node = row.flow.nodes.find((n) => n.id === stepId)
      if (!node || (node.kind !== 'approval' && node.kind !== 'task')) throw new FlowError('conflict')
      const values = validateDecision(node, answers, decision)
      if (row.status !== 'pending' || row.stepId !== stepId) {
        const same = await db.query(
          `SELECT 1 FROM flowminate.reviews WHERE tenant=$1 AND run_id=$2 AND step_id=$3
          AND reviewer=$4 AND decision=$5 AND answers=$6::jsonb`,
          [actor.tenant, id, stepId, actor.user, decision, values],
        )
        if (!same.rowCount) throw new FlowError('conflict')
        return result((await db.query<Row>(readRun + ' AND r.id=$2', [actor.tenant, id])).rows[0]!)
      }
      const next = advance(row.flow, row.quote, stepId, node.kind === 'task' ? 'next' : decision)
      await db.query(
        `INSERT INTO flowminate.reviews (tenant,run_id,step_id,reviewer,decision,answers)
        VALUES ($1,$2,$3,$4,$5,$6)`,
        [actor.tenant, id, stepId, actor.user, decision, values],
      )
      return this.resume(db, actor, row, next, { ...values, ...row.quote })
    })
  }

  list(actor: Principal) {
    return this.within(actor, async (db) => {
      const { rows } = await db.query<Row>(readRun + ' ORDER BY r.updated_at DESC,r.id LIMIT 100', [
        actor.tenant,
      ])
      const ids = rows.map((row) => row.id)
      const versions = await db.query(
        'SELECT version,process_id FROM flowminate.versions WHERE tenant=$1 AND version=ANY($2::int[])',
        [actor.tenant, rows.map((r) => r.version)],
      )
      const events = await db.query(
        `SELECT run_id,node_id AS "nodeId",action,state,output,coalesce(config->>'message','') message FROM flowminate.deliveries WHERE tenant=$1 AND run_id=ANY($2::uuid[]) ORDER BY created_at`,
        [actor.tenant, ids],
      )
      const deliveries = new Map<string, WorkItem['deliveries']>()
      for (const { run_id, ...item } of events.rows) {
        if (!deliveries.has(run_id)) deliveries.set(run_id, [])
        deliveries.get(run_id)!.push(item as WorkItem['deliveries'][number])
      }
      return rows.map((row) => {
        const intake = row.flow.nodes.find(isStart)!
        const labels = Object.fromEntries(intake.fields.map((f) => [f.fieldId, f.label]))
        return {
          ...result(row),
          labels,
          step: row.flow.nodes.find((n) => n.id === row.stepId)!,
          deliveries: deliveries.get(row.id) ?? [],
          processId: versions.rows.find((v) => v.version === row.version).process_id,
          processName: row.flow.name,
        }
      })
    })
  }
}
