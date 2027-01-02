import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'node:net'
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import { apiMigration, draftMigration, migration, routingMigration, studioMigration, PostgresStore } from '@flowminate/postgres'

async function availablePort() {
  const socket = createServer()
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve))
  const port = socket.address().port
  await new Promise((resolve) => socket.close(resolve))
  return port
}

function hasLivePostmaster(databaseDir) {
  try {
    const pid = Number(readFileSync(join(databaseDir, 'postmaster.pid'), 'utf8').split('\n', 1)[0])
    if (!Number.isSafeInteger(pid) || pid <= 0) return false
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ESRCH') return false
    if (error.code === 'EPERM') return true
    throw error
  }
}

export async function database(dir, actions = {}, apis = {}) {
  const databaseDir = join(dir, 'pg')
  const inUse = () =>
    new Error(
      `Database already in use at ${databaseDir}. Stop the running demo with Ctrl+C before starting another instance.`,
    )
  if (hasLivePostmaster(databaseDir)) throw inUse()
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const key = join(dir, 'credentials.json')
  if (!existsSync(key))
    writeFileSync(
      key,
      JSON.stringify({
        admin: randomBytes(32).toString('hex'),
        app: randomBytes(32).toString('hex'),
      }),
      { mode: 0o600, flag: 'wx' },
    )
  const passwords = JSON.parse(readFileSync(key, 'utf8'))
  if (!/^[a-f0-9]{64}$/.test(passwords.app)) throw new Error('Invalid local database configuration')
  const credentials = { host: '127.0.0.1', port: await availablePort(), database: 'postgres' }
  const user = 'flowminate_owner'
  let startupLog = ''
  const server = new EmbeddedPostgres({
    databaseDir,
    port: credentials.port,
    user,
    password: passwords.admin,
    authMethod: 'scram-sha-256',
    persistent: true,
    autoRehydrateSymlinks: true,
    onLog: (line) => {
      if (startupLog !== null) startupLog = (startupLog + line).slice(-4096)
    },
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'unix_socket_directories='],
  })
  if (!existsSync(join(databaseDir, 'PG_VERSION'))) await server.initialise()
  startupLog = ''
  try {
    await server.start()
  } catch (error) {
    if (/postmaster\.pid.*already exists/i.test(startupLog)) throw inUse()
    const reason = startupLog.match(/(?:FATAL|PANIC):\s*([^\n]+)/)?.[1] ?? error?.message
    throw new Error(`PostgreSQL could not start at ${databaseDir}${reason ? ': ' + reason : '.'}`, {
      cause: error,
    })
  } finally {
    startupLog = null
  }
  const admin = new pg.Client({ ...credentials, user, password: passwords.admin })
  try {
    await admin.connect()
    await admin.query('BEGIN')
    if (!(await admin.query("SELECT to_regnamespace('flowminate')")).rows[0].to_regnamespace) {
      await admin.query(migration)
      await admin.query("CREATE ROLE flowminate_app LOGIN PASSWORD '" + passwords.app + "'")
      await admin.query(`GRANT USAGE ON SCHEMA flowminate TO flowminate_app;
        GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA flowminate TO flowminate_app;
        GRANT UPDATE (step_id,status,updated_at) ON flowminate.runs TO flowminate_app;`)
    } else if (
      !(await admin.query("SELECT to_regclass('flowminate.processes') as catalog")).rows[0].catalog
    ) {
      await admin.query(studioMigration)
    }
    if (!(await admin.query("SELECT to_regclass('flowminate.drafts') AS drafts")).rows[0].drafts)
      await admin.query(draftMigration)
    if (
      !(
        await admin.query(
          "SELECT 1 FROM information_schema.columns WHERE table_schema='flowminate' AND table_name='deliveries' AND column_name='api'",
        )
      ).rowCount
    )
      await admin.query(apiMigration)
    const routing = await admin.query(
      "SELECT 1 FROM pg_constraint WHERE conrelid='flowminate.runs'::regclass AND conname='runs_routing_status_check'",
    )
    if (!routing.rowCount) await admin.query(routingMigration)
    await admin.query('GRANT SELECT,INSERT,UPDATE,DELETE ON flowminate.drafts TO flowminate_app')
    await admin.query(`GRANT SELECT,INSERT ON flowminate.processes,flowminate.deliveries TO flowminate_app;
      GRANT UPDATE (archived) ON flowminate.processes TO flowminate_app;
      GRANT UPDATE (state,output,config) ON flowminate.deliveries TO flowminate_app;`)
    await admin.query('COMMIT')
  } catch (error) {
    await admin.end()
    await server.stop()
    throw error
  }
  await admin.end()
  const pool = new pg.Pool({ ...credentials, user: 'flowminate_app', password: passwords.app, max: 5 })
  const clients = new Set()
  pool.on('connect', (client) => {
    const ended = new Promise((resolve) => client.once('end', resolve))
    clients.add(ended)
    ended.then(() => clients.delete(ended))
  })
  pool.on('error', () => console.error('An idle database connection was lost.'))
  return {
    store: new PostgresStore(pool, actions, apis),
    pool,
    async close() {
      await pool.end()
      await Promise.all(clients)
      await server.stop()
    },
  }
}
