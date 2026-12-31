'use client'
import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Inbox,
  FolderKanban,
  Plus,
  RefreshCw,
  Copy,
  Play,
  Archive,
  ArchiveRestore,
  Pencil,
  PanelsTopLeft,
  X,
} from 'lucide-react'
import {
  isStart,
  checkFlow,
  type WorkItem,
  type Version,
  type Flow,
  type Summary,
  type Submission,
} from '@flowminate/core'
import { Dialog, IconButton, Field, useUI } from './shared.js'
import { Studio, type StudioOptions, type Appearance } from './Theme.js'
import { Workbench, parseDraft } from './Editor.js'
import { Entry } from './Forms.js'
export interface WorkspaceProps extends StudioOptions {
  baseUrl: string
  request?: typeof fetch
  draftKey?: string
  initialProcessId?: string
}
type Modal =
  | { kind: 'catalog' | 'inbox' | 'projects' }
  | { kind: 'draftRun' }
  | { kind: 'detail'; item: WorkItem }
  | { kind: 'run'; version: Version; id: string; requestId: string }
  | { kind: 'new'; copy?: Summary }
type Document = { version: Version; flow: Flow; id: string }
function Application({
  baseUrl,
  request = fetch,
  draftKey,
  initialProcessId = 'main',
  appearance,
}: WorkspaceProps & { appearance: Appearance }) {
  const { lang, t, error, status, num } = useUI()
  const [doc, view] = useState<Document>()
  const [items, rows] = useState<WorkItem[]>([])
  const [catalog, list] = useState<Summary[]>([])
  const [modal, open] = useState<Modal>()
  const [busy, lock] = useState(false)
  const [alert, warn] = useState('')
  const [notice, say] = useState('')
  const [name, rename] = useState('')
  const [search, filter] = useState('')
  const [context, menu] = useState<{ id: string; x: number; y: number }>()
  useEffect(() => {
    if (!context) return
    const clear = (e: Event) => {
      if (!(e.target as Element).closest?.('.fm-context')) menu(undefined)
    }
    document.addEventListener('pointerdown', clear, true)
    return () => document.removeEventListener('pointerdown', clear, true)
  }, [context])
  const current = useRef(0)
  const dirty = !!doc && JSON.stringify(doc.flow) !== JSON.stringify(doc.version.flow)
  const draftSaved =
    !!doc?.version.draft && JSON.stringify(doc.flow) === JSON.stringify(doc.version.draft.flow)
  const archived = catalog.find((s) => s.processId === doc?.id)?.archived
  const pending = catalog.reduce((total, s) => total + s.pending, 0)
  const call = useCallback(
    async <T,>(path: string, body?: unknown): Promise<T> => {
      const response = await request(baseUrl + path, {
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
        headers: { 'Accept-Language': lang, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        cache: 'no-store',
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.message)
      return json
    },
    [request, baseUrl, lang],
  )
  async function perform(job: () => Promise<void>) {
    warn('')
    lock(true)
    try {
      await job()
    } catch (err) {
      warn(error(err))
    } finally {
      lock(false)
    }
  }
  const key = (id: string) => (id === 'main' ? draftKey : draftKey + ':' + id)
  const latest = (id: string) =>
    call<Version>('/active?includeDraft=true&processId=' + encodeURIComponent(id))
  async function refresh() {
    const [workflows, runs] = await Promise.all([call<Summary[]>('/catalog'), call<WorkItem[]>('/runs')])
    list(workflows)
    rows(runs)
  }
  function choose(id: string, version: Version) {
    let flow = version.flow
    if (version.draft) {
      if (
        version.draft.baseVersion === version.version ||
        confirm(
          t(
            'نسخه جدیدتری منتشر شده است. پیش‌نویس قبلی باز شود؟',
            'A newer version was published. Open your older draft?',
          ),
        )
      )
        flow = version.draft.flow
    }
    if (draftKey)
      try {
        const saved = JSON.parse(localStorage.getItem(key(id)!) ?? 'null')
        if (saved?.version === version.version && saved.revision === version.draft?.revision)
          flow = parseDraft(JSON.stringify(saved.flow), 'draft')
        else if (saved)
          say(
            t(
              'نسخه عوض شده است. پیش‌نویس قدیمی بارگذاری نشد.',
              'The version changed. Old draft was skipped.',
            ),
          )
      } catch {
        say(t('پیش‌نویس محلی بازیابی نشد.', 'Local draft could not be restored.'))
      }
    if (draftKey)
      try {
        localStorage.setItem(draftKey + ':@last', id)
      } catch {}
    view({ id, version, flow })
    open(undefined)
  }
  async function load() {
    const id = ++current.current
    await perform(async () => {
      const workflows = await call<Summary[]>('/catalog')
      if (id !== current.current) return
      list(workflows)
      let last = initialProcessId
      if (draftKey)
        try {
          last = localStorage.getItem(draftKey + ':@last') ?? last
        } catch {}
      const match =
        workflows.find((s) => s.processId === last && !s.archived) ??
        workflows.find((s) => s.processId === initialProcessId && !s.archived) ??
        workflows.find((s) => !s.archived) ??
        workflows[0]
      if (!match) return open({ kind: 'catalog' })
      const version = await latest(match.processId)
      if (id === current.current) choose(match.processId, version)
    })
  }
  useEffect(() => {
    void load()
    return () => {
      current.current++
    }
  }, [baseUrl, initialProcessId])
  useEffect(() => {
    if (!draftKey || !doc) return
    try {
      if (dirty && !draftSaved)
        localStorage.setItem(
          key(doc.id)!,
          JSON.stringify({
            version: doc.version.version,
            revision: doc.version.draft?.revision,
            flow: doc.flow,
          }),
        )
      else localStorage.removeItem(key(doc.id)!)
    } catch {
      say(t('ذخیره محلی ممکن نیست.', 'Local storage is unavailable.'))
    }
  }, [doc, dirty, draftKey, draftSaved])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => say(''), 3800)
      return () => clearTimeout(timer)
    }
  }, [notice])
  useEffect(() => {
    if (
      modal?.kind !== 'detail' ||
      !modal.item.deliveries.some((d) => d.state === 'queued' || d.state === 'processing')
    )
      return
    const timer = setTimeout(() => {
      void call<WorkItem[]>('/runs')
        .then((next) => {
          const item = next.find((r) => r.id === modal.item.id)
          if (item) open((prev) => (prev === modal ? { kind: 'detail', item } : prev))
        })
        .catch((e) => warn(error(e)))
    }, 1500)
    return () => clearTimeout(timer)
  }, [modal, call])
  function close() {
    if (context) return menu(undefined)
    open(undefined)
    warn('')
  }
  function show(kind: 'catalog' | 'inbox' | 'projects') {
    filter('')
    open({ kind })
    void perform(refresh)
  }
  function run(id: string) {
    void perform(async () =>
      open({ kind: 'run', id, version: await latest(id), requestId: crypto.randomUUID() }),
    )
  }
  async function done(result: Submission) {
    say(status[result.status])
    show(result.status === 'created' ? 'projects' : 'inbox')
  }
  async function saveDraft() {
    if (!doc || busy) return
    const { flow, id, version } = doc
    lock(true)
    try {
      const { revision } = await call<{ revision: string }>('/draft', {
        processId: id,
        flow,
        expected: version.version,
        revision: version.draft?.revision ?? null,
      })
      view((old) =>
        old?.id === id
          ? { ...old, version: { ...version, draft: { flow, revision, baseVersion: version.version } } }
          : old,
      )
      say(t('پیش‌نویس خصوصی ذخیره شد', 'Private draft saved'))
    } finally {
      lock(false)
    }
  }
  async function publish() {
    if (!doc) return
    const { flow, id, version } = doc
    lock(true)
    try {
      const saved = await call<Version>('/publish', {
        expected: version.version,
        flow,
        processId: id,
        draftRevision: version.draft?.revision ?? null,
      })
      view((old) =>
        old?.id === id ? { ...old, version: saved, flow: old.flow === flow ? saved.flow : old.flow } : old,
      )
      say(t('نسخه منتشر شد', 'Version published') + ' · ' + num(saved.version))
      await refresh()
    } finally {
      lock(false)
    }
  }
  function create(copy?: Summary) {
    if (!draftKey && dirty && !draftSaved && !confirm(t('پیش‌نویس کنار گذاشته شود؟', 'Discard draft?')))
      return
    rename(copy ? (copy.name + ' ' + t('کپی', 'Copy')).slice(0, 80) : '')
    open({ kind: 'new', copy })
  }
  async function save(copy?: Summary) {
    const flow: Flow = copy
      ? (await latest(copy.processId)).flow
      : {
          format: 'flowminate',
          version: 1,
          name: '',
          nodes: [
            {
              kind: 'start',
              id: 'entry',
              label: t('ثبت درخواست', 'Request'),
              x: 0,
              y: 0,
              fields: [
                { fieldId: 'customer', label: t('نام مشتری', 'Customer'), type: 'text', required: true },
              ],
            },
            {
              kind: 'task',
              id: 'task',
              label: t('پیگیری', 'Follow up'),
              x: 342,
              y: 0,
              fields: [{ fieldId: 'note', label: t('یادداشت', 'Note'), type: 'textarea', required: true }],
            },
            { kind: 'end', id: 'end', label: t('پایان', 'End'), x: 684, y: 20 },
          ],
          edges: [
            { from: 'entry', port: 'next', to: 'task' },
            { from: 'task', port: 'next', to: 'end' },
          ],
        }
    const id = 'p' + crypto.randomUUID()
    const version = await call<Version>('/publish', {
      expected: 0,
      processId: id,
      flow: { ...flow, name: name.trim() },
    })
    choose(id, version)
    await refresh()
  }
  const catalogTitle = t('فرایندهای CRM', 'CRM workflows'),
    inbox = t('کارتابل و سوابق', 'Inbox and history'),
    projects = t('پروژه‌ها', 'Projects')
  const tools = (
    <>
      <IconButton title={catalogTitle} onClick={() => show('catalog')}>
        <PanelsTopLeft />
        <span>{t('فرایندها', 'Flows')}</span>
      </IconButton>
      <IconButton title={inbox} onClick={() => show('inbox')}>
        <Inbox />
        <span>{t('کارتابل', 'Inbox')}</span>
        {pending > 0 && <sup>{num(pending)}</sup>}
      </IconButton>
      <IconButton title={projects} onClick={() => show('projects')}>
        <FolderKanban />
        <span>{projects}</span>
      </IconButton>
      <i />
    </>
  )
  const failure = alert && (
    <div role="alert" className="fm-error">
      {alert}
      <IconButton title={t('بستن', 'Close')} onClick={() => warn('')}>
        <X />
      </IconButton>
    </div>
  )
  const isCatalog = modal?.kind === 'catalog'
  const intake = modal?.kind === 'run' ? modal.version.flow.nodes.find(isStart) : undefined
  const item = modal?.kind === 'detail' ? modal.item : undefined
  const matches = (s: string) => s.toLowerCase().includes(search.trim().toLowerCase())
  const shown = items.filter(
    (r) =>
      (r.status === 'created') === (modal?.kind === 'projects') &&
      matches([r.processName, ...Object.values(r.quote)].join(' ')),
  )
  const title =
    modal?.kind === 'draftRun'
      ? t('اجرا با تغییرات فرم', 'Run with form changes')
      : modal?.kind === 'new'
        ? modal.copy
          ? t('تکثیر فرایند', 'Duplicate workflow')
          : t('فرایند جدید', 'New workflow')
        : (item?.processName ??
          intake?.label ??
          (isCatalog ? catalogTitle : modal?.kind === 'projects' ? projects : inbox))
  return (
    <>
      {doc ? (
        <Workbench
          key={doc.id}
          {...{ appearance, dirty, busy, tools, publish, archived, saveDraft, draftSaved }}
          flow={doc.flow}
          version={doc.version.version}
          change={(flow) => view((old) => (old ? { ...old, flow } : old))}
          run={() => (dirty ? open({ kind: 'draftRun' }) : run(doc.id))}
        />
      ) : (
        <div className="fm-stack">
          {busy ? (
            t('در حال دریافت…', 'Loading…')
          ) : (
            <button className="fm-btn" onClick={() => void load()}>
              {t('بارگیری', 'Reload')}
            </button>
          )}
        </div>
      )}
      {!modal && alert && <div className="fm-toast">{failure}</div>}
      {!!notice && !modal && (
        <div className="fm-toast" role="status">
          {notice}
        </div>
      )}
      {modal && (
        <Dialog title={title} close={close}>
          {failure}
          {modal.kind === 'draftRun' && doc ? (
            <div className="fm-stack">
              <p>
                {t(
                  'فرم و نمودار پیش‌نویس ممکن است با نسخه منتشرشده متفاوت باشند.',
                  'This draft may use a different form or layout from the published workflow.',
                )}
              </p>
              <button
                className="fm-btn primary"
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    checkFlow(doc.flow)
                    await publish()
                    open({
                      kind: 'run',
                      id: doc.id,
                      version: await latest(doc.id),
                      requestId: crypto.randomUUID(),
                    })
                  })
                }
              >
                {t('انتشار و اجرا', 'Publish and run')}
              </button>
              <button className="fm-btn" disabled={busy} onClick={() => run(doc.id)}>
                {t('اجرای نسخه منتشرشده', 'Run published version')}
              </button>
            </div>
          ) : modal.kind === 'new' ? (
            <form
              className="fm-stack"
              onSubmit={(e) => {
                e.preventDefault()
                void perform(() => save(modal.copy))
              }}
            >
              <Field label={t('نام فرایند', 'Workflow name')}>
                <input required maxLength={80} value={name} onChange={(e) => rename(e.target.value)} />
              </Field>
              <small>
                {modal.copy
                  ? t('از آخرین نسخه منتشرشده تکثیر می‌شود.', 'Copies the published version.')
                  : t(
                      'یک فرم شروع، یک وظیفه و یک پایان ساخته و منتشر می‌شود.',
                      'Creates and publishes a start form, a task and an ending.',
                    )}
              </small>
              <button className="fm-btn primary" disabled={busy || !name.trim()}>
                {t('ایجاد', 'Create')}
              </button>
            </form>
          ) : modal.kind === 'run' && intake ? (
            <div className="fm-stack">
              <small>
                {modal.version.flow.name} · {t('اجرای نسخه منتشرشده', 'Run published version')}{' '}
                {num(modal.version.version)}
              </small>
              <Entry
                node={intake}
                label={t('ثبت و اجرا', 'Submit and run')}
                submit={async (answers) =>
                  done(
                    await call<Submission>('/runs', {
                      answers,
                      version: modal.version.version,
                      processId: modal.id,
                      requestId: modal.requestId,
                    }),
                  )
                }
              />
            </div>
          ) : item ? (
            <div className="fm-stack">
              <div className="fm-row">
                <b>{item.step.label}</b>
                <small>{status[item.status]}</small>
              </div>
              {Object.entries(item.quote).map(([k, v]) => (
                <div className="fm-row" key={k}>
                  <span>{item.labels[k] ?? k}</span>
                  <bdi>{v}</bdi>
                </div>
              ))}
              {item.projectId && <code dir="ltr">{item.projectId}</code>}
              {item.deliveries.map((d) => (
                <div className="fm-record" key={d.nodeId}>
                  <span>
                    {d.action} · {status[d.state]}
                    <small>{d.message}</small>
                    {d.output && <code dir="ltr">{JSON.stringify(d.output)}</code>}
                  </span>
                </div>
              ))}
              {item.status === 'pending' && 'fields' in item.step && (
                <Entry
                  node={item.step}
                  label={t('ثبت پاسخ', 'Submit response')}
                  submit={async (answers, decision) =>
                    done(
                      await call<Submission>('/runs/' + item.id + '/review', {
                        answers,
                        decision,
                        stepId: item.stepId,
                      }),
                    )
                  }
                />
              )}
            </div>
          ) : (
            <div className="fm-stack">
              <div className="fm-row">
                <input
                  className="fm-input"
                  placeholder={t('جستجو…', 'Search…')}
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
                <IconButton
                  title={t('به‌روزرسانی', 'Refresh')}
                  disabled={busy}
                  onClick={() => void perform(refresh)}
                >
                  <RefreshCw />
                </IconButton>
                {isCatalog && (
                  <button className="fm-btn primary" onClick={() => create()}>
                    <Plus />
                    {t('فرایند جدید', 'New workflow')}
                  </button>
                )}
              </div>
              {isCatalog ? (
                catalog
                  .filter((s) => matches(s.name))
                  .map((s) => {
                    const id = s.processId
                    const edit = () => {
                      if (id === doc?.id) return close()
                      if (
                        !draftKey &&
                        dirty &&
                        !draftSaved &&
                        !confirm(t('پیش‌نویس کنار گذاشته شود؟', 'Discard draft?'))
                      )
                        return
                      void perform(async () => choose(id, await latest(id)))
                    }
                    const archive = () =>
                      void perform(async () => {
                        await call('/archive', { processId: id, expected: s.version, archived: !s.archived })
                        await refresh()
                      })
                    return (
                      <div
                        key={id}
                        className={'fm-record ' + (s.archived ? 'archived' : '')}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          menu({
                            id,
                            x: Math.max(6, Math.min(e.clientX, innerWidth - 230)),
                            y: Math.max(6, Math.min(e.clientY, innerHeight - 205)),
                          })
                        }}
                      >
                        <button onClick={edit} disabled={busy}>
                          <strong>{s.name}</strong>
                          <small>
                            {s.archived
                              ? t('بایگانی', 'Archived')
                              : t('نسخه', 'Version') + ' ' + num(s.version)}{' '}
                            · {num(s.count)} {t('اجرا', 'runs')} · {num(s.pending)} {t('باز', 'open')}
                          </small>
                        </button>
                        <IconButton title={t('ویرایش', 'Edit')} disabled={busy || s.archived} onClick={edit}>
                          <Pencil />
                        </IconButton>
                        <IconButton
                          title={t('اجرا', 'Run')}
                          disabled={busy || s.archived}
                          onClick={() => run(id)}
                        >
                          <Play />
                        </IconButton>
                        <IconButton title={t('تکثیر', 'Duplicate')} disabled={busy} onClick={() => create(s)}>
                          <Copy />
                        </IconButton>
                        <IconButton
                          title={s.archived ? t('بازیابی', 'Restore') : t('بایگانی', 'Archive')}
                          disabled={busy}
                          onClick={archive}
                        >
                          {s.archived ? <ArchiveRestore /> : <Archive />}
                        </IconButton>
                        {context?.id === id && (
                          <div
                            className="fm-menu fm-context"
                            style={{ left: context.x, top: context.y }}
                            onClick={() => menu(undefined)}
                          >
                            <button onClick={edit} disabled={busy || s.archived}>
                              <Pencil />
                              {t('ویرایش', 'Edit')}
                            </button>
                            <button onClick={() => run(id)} disabled={busy || s.archived}>
                              <Play />
                              {t('اجرا', 'Run')}
                            </button>
                            <button onClick={() => create(s)} disabled={busy}>
                              <Copy />
                              {t('تکثیر', 'Duplicate')}
                            </button>
                            <button onClick={archive} disabled={busy}>
                              <Archive />
                              {s.archived ? t('بازیابی', 'Restore') : t('بایگانی', 'Archive')}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })
              ) : shown.length ? (
                shown.map((row) => (
                  <button
                    className="fm-record"
                    key={row.id}
                    onClick={() => open({ kind: 'detail', item: row })}
                  >
                    <span>
                      <strong>{row.quote.customer ?? Object.values(row.quote)[0] ?? row.processName}</strong>
                      <small>
                        {row.processName} · {new Date(row.updatedAt).toLocaleString(lang)}
                      </small>
                    </span>
                    {status[row.status]}
                  </button>
                ))
              ) : (
                <small>{t('موردی پیدا نشد.', 'No matches.')}</small>
              )}
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}
export function Workspace(props: WorkspaceProps) {
  return <Studio {...props}>{(appearance) => <Application {...props} appearance={appearance} />}</Studio>
}
