'use client'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  Braces,
  CloudCheck,
  CodeXml,
  Download,
  Ellipsis,
  FileUp,
  Languages,
  Palette,
  Play,
  Redo2,
  Rocket,
  Undo2,
  Workflow,
  X,
  Pencil,
  RotateCcw,
  Check,
  AlignLeft,
  Blocks,
} from 'lucide-react'
import { checkFlow, type Flow } from '@flowminate/core'
import Graph from './Graph.js'
import { Simulation } from './Simulation.js'
import { Studio, type Appearance, type StudioOptions } from './Theme.js'
import { IconButton, useUI, Dialog, Field } from './shared.js'
import { validateDraft } from './Properties.js'
type Props = {
  flow: Flow
  version: number
  dirty: boolean
  change: (f: Flow) => void
  saveDraft?: () => Promise<void>
  draftSaved?: boolean
  publish: () => Promise<void>
  busy: boolean
}
type Mode = 'canvas' | 'json' | 'simulate'
const pretty = (f: Flow) => JSON.stringify(f, null, 2)
export function parseDraft(raw: string, invalid: string) {
  if (raw.length > 1024 * 1024) throw new Error(invalid)
  let definition: unknown
  try {
    definition = JSON.parse(raw)
  } catch (e) {
    throw new Error(
      invalid +
        ' · ' +
        ((e as Error).message.match(/(?:line|position) [0-9]+(?: column [0-9]+)?/)?.[0] ?? 'JSON'),
    )
  }
  return validateDraft(definition, invalid)
}
export function Rail({ appearance, children }: { appearance: Appearance; children?: ReactNode }) {
  const { rtl, t } = useUI()
  return (
    <nav className="fm-rail" aria-label={t('ابزارها', 'Tools')}>
      <div title="Flowminate" className="fm-logo">
        <svg
          width="35"
          height="35"
          fill="none"
          viewBox="0 0 36 36"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
        >
          <path d="M7 30V12q0-6 6-6h12M7 24q0-6 6-6h6" />
          <circle cx="27" cy="6" r="3.2" fill="var(--panel)" />
          <circle cx="21" cy="18" r="3.2" fill="var(--panel)" />
          <circle cx="7" cy="29" r="3.2" fill="var(--panel)" />
        </svg>
      </div>
      {children}
      <span className="fm-spacer" />
      {appearance.switchLanguage && (
        <IconButton title={rtl ? 'English' : 'فارسی'} onClick={appearance.switchLanguage}>
          <Languages />
          <span>{rtl ? 'English' : 'فارسی'}</span>
        </IconButton>
      )}
      <IconButton title={t('تنظیمات ظاهر', 'Appearance')} onClick={appearance.open}>
        <Palette />
        <span>{t('ظاهر', 'Theme')}</span>
      </IconButton>
    </nav>
  )
}
export function Workbench({
  flow,
  version,
  dirty,
  busy,
  change,
  publish,
  saveDraft,
  draftSaved,
  appearance,
  tools,
  run,
  archived,
}: { appearance: Appearance; tools?: ReactNode; run?: () => void; archived?: boolean } & Props) {
  const { lang, t, error, num, rtl } = useUI()
  const [mode, setMode] = useState<Mode>('canvas')
  const [library, show] = useState(false)
  const [saving, saveOptions] = useState(false)
  const [menu, more] = useState(false)
  const [name, rename] = useState<string>()
  const [failure, fail] = useState('')
  const [raw, write] = useState<string>()
  const [issue, diagnose] = useState('')
  const [past, back] = useState<Flow[]>([])
  const [future, forward] = useState<Flow[]>([])
  const [reset, reframe] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const gutter = useRef<HTMLPreElement>(null)
  const invalid = t('JSON نامعتبر است', 'Invalid JSON')
  const text = mode === 'json' ? (raw ?? pretty(flow)) : ''
  const title = t('تغییر نام فرایند', 'Rename workflow')
  function update(next: Flow, source?: string) {
    if (JSON.stringify(next) !== JSON.stringify(flow)) {
      back((old) => [...old.slice(-59), flow])
      forward([])
      change(next)
    }
    write(source)
    diagnose('')
    fail('')
  }
  function undo(redo = false) {
    const stack = redo ? future : past
    if (!stack.length || issue || mode === 'simulate') return
    ;(redo ? forward : back)(stack.slice(0, -1))
    ;(redo ? back : forward)((v) => [...v, flow])
    change(stack[stack.length - 1]!)
    write(undefined)
    fail('')
  }
  async function persist() {
    if (busy || archived || mode === 'simulate' || issue) return
    saveOptions(false)
    if (!saveDraft) return saveOptions(true)
    try {
      fail('')
      await saveDraft()
    } catch (err) {
      fail(error(err))
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const target = e.target
      const studio = file.current?.closest('.fm')
      if (!studio || e.defaultPrevented) return
      if (target === document.body && document.querySelectorAll('.fm-main').length > 1) return
      if (target instanceof Element && target !== document.body && !studio.contains(target)) return
      if (e.key === 'Escape') {
        more(false)
        saveOptions(false)
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.code === 'KeyS' || e.key.toLowerCase() === 's') &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        if (!e.repeat) void persist()
        return
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !document.querySelector('dialog[open]') &&
        !(e.target as Element).closest('input,textarea,[contenteditable]')
      ) {
        if (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y') {
          e.preventDefault()
          undo(e.shiftKey || e.key.toLowerCase() === 'y')
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function validated(action: () => void | Promise<void>) {
    try {
      checkFlow(flow)
      fail('')
      await action()
    } catch (err) {
      fail(error(err))
    }
  }
  function switchTo(next: Mode) {
    if (next === mode) return
    if (
      issue &&
      mode === 'json' &&
      next !== 'json' &&
      !confirm(t('متن نامعتبر کنار گذاشته شود؟', 'Discard invalid text?'))
    )
      return
    const go = () => {
      diagnose('')
      write(undefined)
      setMode(next)
      show(false)
      more(false)
      fail('')
    }
    if (next === 'simulate') void validated(go)
    else go()
  }
  function download() {
    const url = URL.createObjectURL(new Blob([pretty(flow)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = flow.name + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 500)
  }
  const code = mode === 'json'
  const preview = mode === 'simulate'
  const graph = {
    flow,
    library,
    show,
    change: update,
    fail,
    rename: () => rename(flow.name),
    locked: preview || !!issue,
  }
  const undoTitle = t('برگردان', 'Undo'),
    redoTitle = t('انجام دوباره', 'Redo')
  const upload = t('ورود JSON', 'Import JSON'),
    save = t('خروجی JSON', 'Export JSON')
  return (
    <>
      <Rail appearance={appearance}>
        {tools}
        <IconButton
          title={t('کتابخانه گره‌ها', 'Node library')}
          aria-pressed={library}
          disabled={preview || !!issue}
          onClick={() => show(!library)}
        >
          <Blocks />
          <span>{t('گره‌ها', 'Nodes')}</span>
        </IconButton>
      </Rail>
      <main className="fm-main">
        <header className="fm-top">
          <button
            className="fm-name"
            title={title}
            disabled={preview || !!issue}
            onClick={() => rename(flow.name)}
          >
            <span>
              <bdi>{flow.name}</bdi>
              <Pencil />
            </span>
            <small>
              {dirty ? <i /> : <CloudCheck />}
              {archived
                ? t('بایگانی شده', 'Archived')
                : dirty
                  ? draftSaved
                    ? t('پیش‌نویس ذخیره شد', 'Draft saved')
                    : t('تغییرات جدید', 'Unsaved changes')
                  : t('منتشر شده', 'Published')}{' '}
              · {t('نسخه', 'Version')} {num(version)}
            </small>
          </button>
          <div className="fm-switch fm-modes">
            {(
              [
                ['canvas', Workflow, t('بوم', 'Canvas')],
                ['json', CodeXml, t('کد', 'Code')],
                ['simulate', Play, t('شبیه‌سازی', 'Simulate')],
              ] as const
            ).map(([key, Icon, label]) => (
              <button key={key} aria-pressed={key === mode} onClick={() => switchTo(key)}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
          <div className="fm-actions">
            <IconButton
              className="fm-history"
              title={undoTitle}
              disabled={!past.length || preview || !!issue}
              onClick={() => undo()}
            >
              {rtl ? <Redo2 /> : <Undo2 />}
            </IconButton>
            <IconButton
              className="fm-history"
              title={redoTitle}
              disabled={!future.length || preview || !!issue}
              onClick={() => undo(true)}
            >
              {rtl ? <Undo2 /> : <Redo2 />}
            </IconButton>
            <div
              className="fm-more"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) more(false)
              }}
            >
              <IconButton
                title={t('گزینه‌های فرایند', 'Workflow options')}
                aria-expanded={menu}
                onClick={() => more(!menu)}
              >
                <Ellipsis />
              </IconButton>
              {menu && (
                <div className="fm-menu" onClick={() => more(false)}>
                  <button disabled={preview || !!issue} onClick={() => rename(flow.name)}>
                    <Pencil />
                    {title}
                  </button>
                  <button disabled={preview} onClick={() => file.current?.click()}>
                    <FileUp />
                    {upload}
                  </button>
                  <button onClick={download}>
                    <Download />
                    {save}
                  </button>
                  <button disabled={!past.length || preview || !!issue} onClick={() => undo()}>
                    <Undo2 />
                    {undoTitle}
                  </button>
                  <button disabled={!future.length || preview || !!issue} onClick={() => undo(true)}>
                    <Redo2 />
                    {redoTitle}
                  </button>
                </div>
              )}
            </div>
            {run && (
              <button
                className="fm-btn"
                disabled={busy || archived}
                title={
                  dirty
                    ? t('انتخاب نسخه برای اجرا', 'Choose version to run')
                    : t('اجرای نسخه منتشرشده', 'Run published version')
                }
                onClick={run}
              >
                <Play />
                {t('اجرا', 'Run')}
              </button>
            )}
            <div
              className="fm-more"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) saveOptions(false)
              }}
            >
              <button
                className="fm-btn primary"
                disabled={busy || preview || !!issue || archived}
                aria-expanded={saving}
                onClick={() => saveOptions(!saving)}
              >
                <CloudCheck />
                {t('ذخیره', 'Save')}
              </button>
              {saving && (
                <div className="fm-menu" onClick={() => saveOptions(false)}>
                  {saveDraft && (
                    <button onClick={() => void persist()}>
                      <CloudCheck />
                      {t('ذخیره پیش‌نویس', 'Save draft')} <kbd dir="ltr">Ctrl+S</kbd>
                    </button>
                  )}
                  <button onClick={() => void validated(publish)}>
                    <Rocket />
                    {t('ذخیره و انتشار', 'Save and publish')}
                  </button>
                </div>
              )}
            </div>
          </div>
          <input
            hidden
            ref={file}
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                if (f.size > 1024 * 1024)
                  throw new Error(t('حداکثر حجم فایل ۱ مگابایت است.', 'Maximum file size is 1 MB.'))
                const imported = parseDraft(await f.text(), invalid)
                if (
                  (dirty || issue) &&
                  !confirm(t('پیش‌نویس با فایل جایگزین شود؟', 'Replace the draft with this file?'))
                )
                  return
                update(imported)
                reframe((v) => v + 1)
              } catch (err) {
                fail(error(err))
              }
            }}
          />
        </header>
        {failure && (
          <div className="fm-error" role="alert">
            {failure}
            <IconButton title={t('بستن', 'Close')} onClick={() => fail('')}>
              <X />
            </IconButton>
          </div>
        )}
        <div className={'fm-body ' + mode}>
          {preview ? (
            <Simulation flow={flow} close={() => switchTo('canvas')}>
              {(frames, index) => <Graph {...graph} frames={frames} index={index} />}
            </Simulation>
          ) : (
            <Graph key={reset} {...graph} />
          )}
          {code && (
            <aside className="fm-side fm-code">
              <div className="fm-heading">
                <Braces size={18} />
                <strong>JSON</strong>
                <IconButton title={upload} onClick={() => file.current?.click()}>
                  <FileUp />
                </IconButton>
                <IconButton title={save} onClick={download}>
                  <Download />
                </IconButton>
                <IconButton
                  title={t('قالب‌بندی', 'Format')}
                  disabled={!!issue}
                  onClick={() => write(undefined)}
                >
                  <AlignLeft />
                </IconButton>
                <IconButton
                  title={t('بازگشت به آخرین نسخه معتبر', 'Restore valid JSON')}
                  onClick={() => {
                    write(undefined)
                    diagnose('')
                  }}
                >
                  <RotateCcw />
                </IconButton>
                <IconButton title={t('بستن', 'Close')} onClick={() => switchTo('canvas')}>
                  <X />
                </IconButton>
              </div>
              <div className="fm-codebox" dir="ltr">
                <pre ref={gutter} aria-hidden>
                  {text
                    .split('\n')
                    .map((_, i) => i + 1)
                    .join('\n')}
                </pre>
                <textarea
                  autoCapitalize="off"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="JSON"
                  wrap="off"
                  value={text}
                  onScroll={(e) => {
                    if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
                  }}
                  onChange={(e) => {
                    const value = e.target.value
                    try {
                      const parsed = parseDraft(value, invalid)
                      update(parsed, value)
                    } catch (err) {
                      write(value)
                      diagnose(error(err))
                    }
                  }}
                />
              </div>
              <div className={issue ? 'fm-error' : 'fm-ok'} role="status">
                {issue || (
                  <>
                    <Check size={16} />
                    {t('همگام با بوم', 'Synced with canvas')}
                  </>
                )}
              </div>
            </aside>
          )}
        </div>
      </main>
      {name !== undefined && (
        <Dialog title={title} close={() => rename(undefined)}>
          <form
            className="fm-stack"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) {
                update({ ...flow, name: name.trim() })
                rename(undefined)
              }
            }}
          >
            <Field label={t('نام فرایند', 'Workflow name')}>
              <input required maxLength={80} value={name} onChange={(e) => rename(e.target.value)} />
            </Field>
            <button className="fm-btn primary">{t('ذخیره', 'Save')}</button>
          </form>
        </Dialog>
      )}
    </>
  )
}
export default function Designer(props: Props & StudioOptions) {
  return <Studio {...props}>{(appearance) => <Workbench {...props} appearance={appearance} />}</Studio>
}
