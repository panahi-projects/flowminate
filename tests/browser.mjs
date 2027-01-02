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
      'Start project',
      'Close lead',
      'Log activity',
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
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node.selected').length === 2)
  const initial = await nodes.nth(0).boundingBox()
  const peer = await nodes.nth(1).boundingBox()
  await page.mouse.move(initial.x + 60, initial.y + 35)
  await page.mouse.down()
  await page.mouse.move(initial.x + 85, initial.y + 75, { steps: 12 })
  await page.mouse.up()
  await settle()
  const dy = (await nodes.nth(0).boundingBox()).y - initial.y
  assert.ok(
    dy > 25 && Math.abs((await nodes.nth(1).boundingBox()).y - peer.y - dy) < 1,
    'grouped drag moves both nodes by the same offset',
  )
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
  await click('Code')
  const beforeOverlap = JSON.parse(await editor.inputValue())
  const overlap = structuredClone(beforeOverlap)
  overlap.nodes.push({ ...overlap.nodes[0], id: 'duplicateSource' })
  overlap.edges.push({ ...overlap.edges[0], from: 'duplicateSource' })
  await editor.fill(JSON.stringify(overlap))
  await click('Canvas')
  await settle()
  const point = await page
    .locator('.react-flow__edge-interaction')
    .first()
    .evaluate((path) => {
      const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM())
      return { x: p.x, y: p.y }
    })
  await page.mouse.click(point.x, point.y)
  const picker = page.getByLabel('Choose connection')
  await picker.waitFor()
  assert.equal(await picker.locator('option').count(), 2)
  await picker.selectOption('contact:next')
  await page.locator('.fm-selection').getByText('Edit', { exact: true }).click()
  await dialog.getByLabel('Source side').selectOption('bottom')
  await dialog.getByLabel('Target side').selectOption('top')
  await click('Save changes')
  await click('Code')
  const edited = JSON.parse(await editor.inputValue())
  assert.equal(edited.edges[0].sourceSide, 'bottom')
  assert.equal(edited.edges.at(-1).sourceSide, undefined)
  await editor.fill(JSON.stringify(beforeOverlap))
  await click('Canvas')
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
  await editor.fill(JSON.stringify(restored))
  await click('Canvas')
  await settle()
  await nodes.first().locator('strong').dblclick()
  await click('Form builder')
  await dialog.locator('.fb-cell').first().click()
  const resize = dialog.locator('.fb-resize[data-side="1"]')
  for (let i = 0; i < 6; i++) await resize.press('ArrowLeft')
  await dialog.locator('.fm-tabs').getByText('Preview').click()
  const preview = dialog.locator('.fm-entry input')
  assert.ok(Math.abs((await preview.first().boundingBox()).y - (await preview.nth(1).boundingBox()).y) < 3)
  await click('Save changes')
  await click('Code')
  assert.equal(JSON.parse(await editor.inputValue()).nodes[0].fields[0].gridColumn, 6)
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
  await nodes.nth(3).locator('strong').dblclick()
  await dialog.getByLabel('On error').selectOption('lost')
  await click('Save changes')
  await click('Code')
  const routed = JSON.parse(await editor.inputValue())
  assert.ok(routed.edges.some((e) => e.port === 'error' && e.from === 'remind' && e.to === 'lost'))
  routed.nodes.push({
    id: 'check',
    label: 'Verify details',
    x: 900,
    y: 480,
    kind: 'task',
    fields: ['email', 'url', 'radio', 'checkbox', 'select'].map((type) => ({
      fieldId: type,
      label: type,
      type,
      required: true,
      ...(['radio', 'select'].includes(type)
        ? { options: [{ label: 'No', value: 'no', disabled: true }, 'Yes'] }
        : {}),
    })),
  })
  routed.edges.find((e) => e.from === 'remind' && e.port === 'next').to = 'check'
  routed.edges.push({ from: 'check', port: 'next', to: 'wait' })
  await editor.fill(JSON.stringify(routed))
  const requests = []
  page.on('request', (request) => {
    if (request.method() === 'POST') requests.push(request.url())
  })
  await page.evaluate(() => {
    window.simulated = []
    document.addEventListener(
      'submit',
      (event) => {
        if (!event.target.closest('.fm-simulation')) return
        window.simulated.push(
          [...event.target.querySelectorAll('input, textarea, select')].map((el) =>
            ['radio', 'checkbox'].includes(el.type) ? el.checked : el.value,
          ),
        )
      },
      true,
    )
  })
  await click('Simulate')
  const panel = page.locator('.fm-simulation')
  await panel.getByText('Path 1 / 4').waitFor()
  await click('Pause')
  await panel.getByLabel('Speed').selectOption('4')
  await click('Resume')
  await panel.getByText('Simulated failure', { exact: false }).waitFor({ timeout: 18000 })
  await panel.getByText('Last path finished').waitFor()
  await page.locator('.react-flow__node[data-id="remind"] .fm-failed').waitFor()
  const submissions = await page.evaluate(() => window.simulated)
  assert.equal(submissions.length, 7)
  assert.ok(Number(submissions[0][2]) >= 70 && Number(submissions[4][2]) < 70)
  assert.ok(submissions[1][0] && submissions[3][0], 'both approval forms received notes')
  assert.ok(submissions[5].includes('demo@example.com') && submissions[5].includes(true))
  assert.match(await panel.locator('.fm-json').innerText(), /"current": "lost"/)
  assert.deepEqual(requests, [])
  await click('Replay')
  await panel.getByText('Path 1 / 4').waitFor()
  await click('Pause')
  await click('Next path')
  await panel.getByText('Path 2 / 4').waitFor()
  await click('Previous path')
  await panel.getByLabel('Simulation mode').selectOption('manual')
  await panel.locator('details input').nth(2).fill('54')
  await click('Next step')
  await panel.locator('.fm-trace button[aria-current="step"]').filter({ hasText: routed.nodes[1].label }).waitFor()
  assert.match(await panel.locator('.fm-json').innerText(), /"branch": "no"/)
  await button('Resume').waitFor()
  await click('Canvas')
  assert.deepEqual(errors, [])
})
