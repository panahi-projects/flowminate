import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

test('Studio edits and restores private workflows in an isolated demo', { timeout: 90000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flowminate-ui-'))
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise((resolve) => probe.close(resolve))
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: 'apps/demo',
    env: { ...process.env, PORT: String(port), FLOWMINATE_DATA_DIR: dir },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM')
      await once(server, 'exit')
    }
    await rm(dir, { recursive: true, force: true })
  })
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (data) => {
      if (data.toString().includes('Flowminate  http')) resolve()
    })
    server.once('exit', () => reject(Error('Demo stopped before becoming ready')))
  })
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    chromiumSandbox: !!process.env.CHROME_BIN,
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.setDefaultTimeout(6500)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const nodes = page.locator('.react-flow__node')
  const dialog = page.locator('dialog.fm-dialog')
  const editor = page.locator('.fm-codebox textarea')
  const settle = () => page.waitForTimeout(500)
  const saved = async () => {
    const response = page.waitForResponse((r) => r.url().endsWith('/flows/draft'))
    await page.keyboard.press('Control+s')
    assert.equal((await response).status(), 200)
  }
  await page.goto('http://127.0.0.1:' + port)
  await nodes.first().waitFor()
  await click('English')
  await settle()
  if (process.env.FLOWMINATE_SCREENSHOT) {
    await click('Code')
    const example = JSON.parse(await editor.inputValue())
    example.name = 'Lead qualification'
    const names = [
      'Capture lead',
      'Check lead score',
      'Sales review',
      'Send follow-up',
      'Create project',
      'Close lead',
      'Follow-up logged',
    ]
    example.nodes.forEach((node, i) => {
      node.label = names[i]
    })
    example.nodes[0].fields.forEach((f, i) => {
      f.label = ['Full name', 'Phone', 'Lead score'][i]
    })
    example.nodes[3].config.message = 'Follow up with {{customer}}'
    await editor.fill(JSON.stringify(example))
    await click('Canvas')
    await click('Save')
    await click('Save and publish')
    await page.getByText(/Version published/).waitFor()
    await page.locator('.fm-toast').waitFor({ state: 'hidden' })
    await page.screenshot({ path: process.env.FLOWMINATE_SCREENSHOT })
  }
  await click('CRM workflows')
  await dialog.waitFor()
  await page.mouse.click(10, 125)
  await dialog.waitFor({ state: 'hidden' })
  await nodes.nth(0).locator('strong').click()
  await nodes
    .nth(1)
    .locator('strong')
    .click({ modifiers: ['Control'] })
  await click('Delete selection')
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 5)
  await click('Undo')
  await settle()
  const rect = await nodes.first().boundingBox()
  await page.mouse.move(rect.x - 15, rect.y - 25)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width + 170, rect.y + rect.height + 20, { steps: 15 })
  await page.mouse.up()
  await button('Delete selection').waitFor()
  await page.mouse.click(220, 145)
  await click('Add node')
  await click('Custom API node')
  await dialog.getByLabel('Node name').fill('My custom step')
  await dialog.getByLabel('API operation').selectOption('crm')
  await dialog.getByLabel('Approved path').selectOption('contacts/update')
  await dialog.getByLabel('customerId', { exact: true }).fill('{{contact.customerId}}')
  await click('Save changes')
  await click('Code')
  const raw = JSON.parse(await editor.inputValue())
  assert.equal(raw.nodes.at(-1).api.path, 'contacts/update')
  raw.nodes[0].x = 42
  raw.edges[0].sourceSide = 'bottom'
  raw.edges[0].targetSide = 'top'
  await editor.fill(JSON.stringify(raw))
  await saved()
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await nodes.first().waitFor()
  await click('English')
  await click('Code')
  const restored = JSON.parse(await editor.inputValue())
  assert.equal(restored.nodes[0].x, 42)
  assert.equal(restored.edges[0].sourceSide, 'bottom')
  assert.equal(restored.edges[0].targetSide, 'top')
  assert.equal(restored.nodes.at(-1).label, 'My custom step')
  restored.nodes.pop()
  restored.nodes[0].fields[0].gridColumn = 6
  await editor.fill(JSON.stringify(restored))
  await click('Canvas')
  await click('Save')
  await click('Save and publish')
  await page.getByText(/Version published/).waitFor()
  await click('Run')
  const fields = dialog.locator('.fm-entry input')
  const a = await fields.nth(0).boundingBox(),
    b = await fields.nth(1).boundingBox()
  assert.ok(Math.abs(a.y - b.y) < 3 && a.x !== b.x, 'two half-width fields share a row')
  await page.keyboard.press('Escape')
  for (const width of [390, 1000, 360, 1440]) {
    await click('Simulate')
    await page.setViewportSize({ width, height: 840 })
    await click('Canvas')
  }
  await settle()
  assert.deepEqual(errors, [])
})
