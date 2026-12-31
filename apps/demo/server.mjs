import 'reflect-metadata'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import next from 'next'
import { NestFactory } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { FlowModule } from '@flowminate/nestjs'
import { database } from './database.mjs'
import { sample } from './sample.mjs'
import { workflows, demoActions, demoApis } from './crm.mjs'

process.umask(0o077)
const port = Number(process.env.PORT ?? 3000)
const hostname = '127.0.0.1'
const dev = process.argv.includes('--dev')
const actor = { tenant: 'local', user: 'demo', permissions: ['read', 'publish', 'submit', 'review'] }
const session = randomBytes(32).toString('hex')
const cookie = 'flowminate_session=' + session
let db, front, api, worker
const server = createServer()
let stopping = false
async function close() {
  if (stopping) return
  stopping = true
  clearInterval(worker)
  server.close()
  await Promise.allSettled([front?.close(), api?.close()])
  await db?.close()
}
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => close().then(() => process.exit(0)))

try {
  db = await database(resolve(process.env.FLOWMINATE_DATA_DIR ?? '.flowminate'), demoActions, demoApis)
  front = next({ dev, hostname, port, webpack: true })
  api = await NestFactory.create(
    FlowModule.register({
      store: db.store,
      defaultLocale: 'fa',
      authenticate: (request) => (request.headers.authorization === 'Bearer ' + session ? actor : null),
    }),
    { logger: ['error', 'warn'], abortOnError: false },
  )
  if (!(await db.store.active(actor))) await db.store.publish(actor, 0, sample)
  for (const [id, flow] of Object.entries(workflows)) {
    if (!(await db.store.active(actor, id))) await db.store.publish(actor, 0, flow, id)
  }
  let working = false
  worker = setInterval(async () => {
    if (working || stopping) return
    working = true
    try {
      await db.store.dispatch({ ...actor, user: 'local-worker', permissions: ['dispatch'] })
    } catch {
      if (!stopping) console.error('Could not process queued actions.')
    } finally {
      working = false
    }
  }, 1000)
  await api.init()
  const spec = SwaggerModule.createDocument(
    api,
    new DocumentBuilder().setTitle('Flowminate').setVersion('1').addBearerAuth().build(),
  )
  await front.prepare()
  const handle = front.getRequestHandler()
  const serveApi = api.getHttpAdapter().getInstance()
  server.on('request', (req, res) => {
    const host = req.headers.host
    if (host !== hostname + ':' + port && host !== 'localhost:' + port) return res.writeHead(403).end()
    if (req.url.startsWith('/flows/') || req.url === '/openapi.json') {
      if (req.method !== 'GET' && req.headers.origin !== 'http://' + host) return res.writeHead(403).end()
      const signedIn = req.headers.cookie?.split(/;\s*/).includes(cookie)
      if (req.url === '/openapi.json') {
        if (!signedIn) return res.writeHead(401).end()
        return res
          .writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' })
          .end(JSON.stringify(spec))
      }
      delete req.headers.authorization
      if (signedIn) req.headers.authorization = 'Bearer ' + session
      return serveApi(req, res)
    }
    if (req.url.split('?')[0] === '/')
      res.setHeader('Set-Cookie', cookie + '; HttpOnly; SameSite=Strict; Path=/')
    return handle(req, res)
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, hostname, ok))
  console.log('Flowminate  http://' + hostname + ':' + port)
} catch (error) {
  process.exitCode = 1
  console.error('Flowminate:', error?.message ?? 'Unable to start the local demo.')
  await close()
}
