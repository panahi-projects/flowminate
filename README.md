# Flowminate Studio

![A lead qualification workflow in Flowminate Studio’s dark theme, branching into sales review or Telegram follow-up](docs/images/studio-dark.png)

[فارسی](docs/README.fa.md) · [Product roadmap in Persian](docs/roadmap.fa.md) · [Design plan in Persian](docs/Flowminate-plan.fa.html) · [CI](https://github.com/panahi-projects/flowminate/actions/workflows/ci.yml)

Flowminate is an embeddable workflow designer and execution engine. Build forms and approval paths on a React Flow canvas, edit the same definition as JSON, and run published versions through NestJS and PostgreSQL.

## Try the CRM demo

Use Node.js 24 or 26 and npm on Linux. Run as a regular user so the embedded PostgreSQL server can start.

```sh
npm ci --ignore-scripts
npm run dev
```

Open [the local studio](http://127.0.0.1:3000) and select **English** in the navigation rail. The demo opens in Persian. Switching language changes the interface and direction while preserving your workflow's text.

1. In **Flows**, open lead qualification. Double-click a node to change its settings. For a form, select a field and drag a side handle to change its width.
2. Open **Simulate**. **All paths** plays each start-to-end route once, including approvals, rejections and configured error paths. Each form opens, fills and submits locally. Use **Custom path** to try a score of 54 or 85 and choose the manager's decision.
3. Use **Ctrl+S** or **Cmd+S** to save a private draft. **Save → Save and publish** validates the graph and creates a version. Requests already in progress continue on their original versions.
4. Use **Run** to submit a test record. Check **Inbox** for pending tasks and delivery results, or **Projects** for created projects. Outbound integrations in this demo are simulated.

The demo gives local visitors a shared demo identity with full workflow permissions. Use synthetic data and keep it on loopback. Its private data directory defaults to `apps/demo/.flowminate`. Stop a running instance with Ctrl+C before restarting. Set `PORT` and `FLOWMINATE_DATA_DIR` for a separate instance.

## Edit a workflow

| Task | Control |
| --- | --- |
| Add a step | Drag from **Nodes** or choose **Custom form node** or **Custom API node**. |
| Change connections | Drag a line endpoint or double-click the line to set its ports, sides, style and animation. The connection selector lets you pick overlapping lines. |
| Select several elements | Drag on the canvas in Select mode, or Ctrl/Cmd-click individual nodes and lines. Move selected nodes together, toggle selected animations or delete the selection. |
| Undo and redo | Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z |
| Edit or transfer data | **Code** synchronizes valid JSON with the canvas. Import and export use version 1 of the Flowminate format. |
| Reuse a workflow | Duplicate its published version in **Flows**. Archive it to stop new submissions and retain its history. |

Drafts support incomplete graphs. Coordinates, endpoint sides, form grid spans and line styles travel with the definition. The canvas adapts its presentation to narrow screens and text direction. Publication requires one start, connected outputs, no cycles and a reachable success endpoint. The current limits are 80 nodes, 160 connections, 24 fields per form and a 1 MiB JSON import. Forms support text, textarea, number, email, telephone, URL, select, radio and checkbox fields. The portable schema stores supported field properties and grid dimensions. Nested groups, custom CSS and executable validators are outside that schema.

Simulation generates inputs for each route. If it cannot find a matching sample, it marks the forced branch in the trace. Simulated failures exercise the recovery path without calling external services. Use **Previous path** and **Next path** to jump between scenarios.

## Embed in an application

| Workspace | Responsibility |
| --- | --- |
| [@flowminate/core](packages/core) | Portable definitions, validation, conditions and routing |
| [@flowminate/react](packages/react) | Workspace, controlled Designer, forms and simulation |
| [@flowminate/postgres](packages/postgres) | Versioned definitions, private drafts, tasks, projects and delivery queue |
| [@flowminate/nestjs](packages/nestjs) | Authorized endpoints and OpenAPI contracts |

Build from the workspace with `npm run build:packages`. To use local packages in another project, download the tarballs from a successful CI run or use `npm pack --workspace=@flowminate/react` and repeat for each dependency. Install the core tarball with each consumer. Install the peer dependencies listed in each package manifest.

### React and Next.js

Import the styles in the order used in [the demo layout](apps/demo/app/layout.tsx). Render the workspace in a client component.

```tsx
'use client'

import { Workspace } from '@flowminate/react'

export function DesignerPage() {
  return (
    <Workspace
      baseUrl="/flows"
      initialProcessId="leads"
      i18n={{ enabled: true, locale: 'en' }}
      theme={{ mode: 'dark', side: 'left', storageKey: 'crm:appearance' }}
    />
  )
}
```

Set `i18n={{ enabled: false, locale: 'en' }}` for a fixed English interface or `i18n={false}` for fixed Persian. Theme modes are `dark`, `light` and `system`. Override `accent`, `canvas`, `panel`, `node` and `line` in the light or dark palette. Set `--flowminate-height` when embedding in a smaller container.

The optional `draftKey` enables browser recovery and restores the last workflow. Scope it to the signed-in user and tenant. The database stores explicit draft saves. Use `request` to supply a session-aware fetch implementation. For a controlled editor, pass `flow`, `version`, `dirty`, `busy`, `change`, `saveDraft` and `publish` to `Designer`.

See [the demo client](apps/demo/app/page.tsx) for a custom CRM tag, a context menu action and API metadata. Host code can supply `renderNode` to render a full card or `render` for its detail area.

### NestJS and PostgreSQL

Use a dedicated migration role. For a new database apply the exported `migration` once. It includes all current tables. For older installations apply only the missing migrations, in order, from `studioMigration`, `draftMigration`, `apiMigration` and `routingMigration`. Back up the database first. Use a separate runtime role subject to row-level security. [The database bootstrap](apps/demo/database.mjs) shows the checks and grants.

Register `FlowModule.register({ store, authenticate, defaultLocale: 'en' })`. Resolve `{ tenant, user, permissions }` from the authenticated session, returning `null` for anonymous requests. The demo serves [OpenAPI JSON](http://127.0.0.1:3000/openapi.json) after a visit to the studio.

| Operation | Permission |
| --- | --- |
| GET /flows/catalog, GET /flows/active?processId=leads | read |
| GET /flows/active?processId=leads&includeDraft=true | read, plus publish to receive the caller's draft |
| POST /flows/draft, /flows/publish, /flows/archive | publish |
| POST /flows/runs | submit |
| POST /flows/runs/{id}/review | review |
| GET /flows/runs | read, latest 100 runs in the tenant |

Send the current published version as `expected`, or zero for a new workflow. A draft save sends its current `revision`, initially null. Pass that value as `draftRevision` when publishing to detect stale edits. Use a fresh UUID as `requestId` for each submission, reusing it on retry.

### Connect APIs and actions

Configure an operation on a node and use `{{customer}}` for an intake value. To use an earlier response, reference the node ID and output, for example `{{contact.customerId}}`. The host registers operations and approves response fields. For an HTTP operation the host controls the HTTPS base URL, accepted relative paths, method (POST) and credentials.

```ts
import { PostgresStore, httpOperation } from '@flowminate/postgres'

const store = new PostgresStore(pool, actions, {
  lookupCustomer: {
    inputs: ['name'],
    outputs: ['customerId'],
    execute: ({ actor, inputs }) => crm.lookup(actor.tenant, inputs.name),
  },
  crm: httpOperation({
    baseUrl: 'https://crm.example.com/v1/',
    paths: ['contacts/update', 'leads/create'],
    inputs: ['customerId'],
    outputs: ['receipt'],
    headers: async tenant => ({ Authorization: 'Bearer ' + await vault.token(tenant) }),
  }),
})
```

Provide matching `apis` metadata to React. The [demo operations](apps/demo/crm.mjs) use local mock data. Register custom actions with an exact list of public configuration keys and an `execute` handler. For Telegram and Bale, `botAction(provider, credentials)` accepts a tenant-specific resolver returning `{ token, chatId }`. Keep secrets in the host.

Run `store.dispatch(workerPrincipal)` periodically for each tenant with the `dispatch` permission. Jobs execute in run order. Responses feed downstream API inputs and action templates. Workflow conditions currently evaluate intake fields. Choose **On error** in a node's settings or connect its red output to a recovery step. Each node supports one optional `error` port. An action or API with that port holds the run in `processing` until dispatch succeeds or follows the error path. This includes APIs attached to forms on entry. Unconnected deliveries keep their independent status. Invalid form input stays on the form for correction. A failed or interrupted delivery needs review before a retry. Use the delivery ID for idempotency.

## Verify and release

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Tests create temporary databases and use simulated integrations. CI checks Node.js 24 and 26, exercises Chromium on 24 and uploads four installable package archives.

For a release, update the selected package version and any dependency ranges, then refresh the lockfile. In **Actions → Publish npm package**, select one workspace. The default run tests and packs it, then runs npm's dry run. For live releases, configure each scoped package's npm trusted publisher for this repository, workflow `publish.yml` and environment `npm`. Grant the team publish access to the npm scope. Publish core first, then the dependent packages. Enable **Publish to npm** only for the intended release on `main`.
