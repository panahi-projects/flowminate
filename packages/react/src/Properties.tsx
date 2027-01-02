'use client'
import { Suspense, lazy, useState, useRef } from 'react'
import { SlidersHorizontal, PanelsTopLeft, Eye, Check, Plus, Trash2 } from 'lucide-react'
import { draft, isStart, ports, step, type Step, type Flow, type Link } from '@flowminate/core'
import type { Schema } from 'react-forminate-builder'
import { ApiSettings } from './ApiSettings.js'
import { Dialog, useUI, Field } from './shared.js'
import { Entry } from './Forms.js'
const Builder = lazy(() => import('./Builder.js'))
export const operators = { eq: '=', neq: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', contains: '⊃' }
export const edgeKey = (edge: Link) => edge.from + ':' + edge.port
export type Target = { node: Step; edge?: never } | { node?: never; edge: Link }
export function canLink(flow: Flow, edge: Link, old?: Link) {
  const source = flow.nodes.find((n) => n.id === edge.from)
  return (
    !!source &&
    edge.from !== edge.to &&
    flow.nodes.some((n) => n.id === edge.to && !isStart(n)) &&
    (edge.port === 'error' || (ports[source.kind] as readonly string[]).includes(edge.port)) &&
    !flow.edges.some((e) => e !== old && edgeKey(edge) === edgeKey(e))
  )
}
export function validateDraft(input: unknown, invalid: string) {
  const parsed = draft.safeParse(input)
  if (!parsed.success) throw new Error(invalid + ' · ' + parsed.error.issues[0]?.path.join('.'))
  const flow = parsed.data
  if (new Set(flow.nodes.map((n) => n.id)).size !== flow.nodes.length)
    throw new Error(invalid + ' · nodes.id')
  const bad = flow.edges.findIndex((e) => !canLink(flow, e, e))
  if (bad !== -1) throw new Error(invalid + ' · edges.' + bad)
  return flow
}
export function Properties({
  flow,
  target,
  save,
  close,
  remove,
  insert,
  inserted,
}: {
  flow: Flow
  target: Target
  save: (f: Flow) => void
  close: () => void
  remove: () => void
  insert: (edge: Link) => void
  inserted?: boolean
}) {
  const { t, port, meta, lang, error } = useUI()
  const [node, set] = useState(target.node)
  const errorEdge = flow.edges.find((e) => e.from === target.node?.id && e.port === 'error')
  const [fallback, route] = useState(errorEdge?.to ?? '')
  const [edge, wire] = useState(target.edge)
  const [tab, switchTab] = useState(inserted ? 1 : 0)
  const [failure, fail] = useState('')
  const [verified, verify] = useState(false)
  const schema = useRef<Schema | undefined>(undefined)
  const input = flow.nodes.find(isStart)?.fields ?? []
  const from = flow.nodes.find((n) => n.id === edge?.from)
  const action = node?.kind === 'action' ? meta(node.kind, node.action).spec : undefined
  async function commit(to?: number) {
    try {
      let value = node
      if (node && 'fields' in node && schema.current) {
        const { readForm } = await import('./Builder.js')
        value = readForm(node, schema.current, t)
        set(value)
        schema.current = undefined
      }
      fail('')
      verify(false)
      if (to !== undefined) return switchTab(to)
      if (value) {
        const parsed = step.safeParse(value)
        if (!parsed.success)
          throw new Error(t('عنوان و تنظیمات گره را کامل کنید.', 'Check the name and settings.'))
        const edges = flow.edges.filter((e) => e !== errorEdge)
        if (fallback) edges.push({ ...errorEdge, from: value.id, port: 'error', to: fallback })
        save({
          ...flow,
          edges: fallback === (errorEdge?.to ?? '') ? flow.edges : edges,
          nodes: flow.nodes.map((n) => (n.id === value!.id ? parsed.data : n)),
        })
      } else if (edge) {
        if (!canLink(flow, edge, target.edge))
          throw new Error(
            t('این خروجی اشغال شده یا مقصد نامعتبر است.', 'Output is in use or the destination is invalid.'),
          )
        save({ ...flow, edges: flow.edges.map((e) => (e === target.edge ? edge : e)) })
      }
      close()
    } catch (e) {
      fail(error(e))
    }
  }
  function cancel() {
    if (
      (schema.current || fallback !== (errorEdge?.to ?? '') || JSON.stringify(node ?? edge) !== JSON.stringify(target.node ?? target.edge)) &&
      !confirm(t('ویرایش‌های این پنجره کنار گذاشته شوند؟', 'Discard changes in this dialog?'))
    )
      return
    close()
  }
  return (
    <Dialog
      close={cancel}
      wide={tab === 1}
      title={node ? t('ویرایش گره', 'Edit node') + ' · ' + node.label : t('ویرایش اتصال', 'Edit connection')}
    >
      {node && 'fields' in node && (
        <div className="fm-tabs">
          {[t('تنظیمات', 'Settings'), t('فرم‌ساز', 'Form builder'), t('پیش‌نمایش', 'Preview')].map(
            (label, i) => {
              const I = [SlidersHorizontal, PanelsTopLeft, Eye][i]!
              return (
                <button
                  key={label}
                  aria-pressed={tab === i}
                  onClick={() => {
                    if (i !== tab) void commit(i)
                  }}
                >
                  <I />
                  {label}
                </button>
              )
            },
          )}
        </div>
      )}
      {failure && (
        <div className="fm-error" role="alert">
          {failure}
        </div>
      )}
      {tab === 1 && node && 'fields' in node ? (
        <Suspense fallback={<p>…</p>}>
          <Builder node={node} data={schema} apply={() => void commit(2)} />
        </Suspense>
      ) : (
        <div className="fm-stack">
          {tab === 2 && node && 'fields' in node ? (
            <>
              <Entry node={node} label={t('آزمون فرم', 'Test form')} submit={() => verify(true)} />
              {verified && (
                <span role="status">
                  {t('ورودی معتبر است. چیزی ذخیره نشد.', 'Valid input. Nothing saved.')}
                </span>
              )}
            </>
          ) : node ? (
            <>
              <Field label={t('عنوان گره', 'Node name')}>
                <input
                  dir="auto"
                  maxLength={72}
                  value={node.label}
                  onChange={(e) => set({ ...node, label: e.target.value })}
                />
              </Field>
              {node.custom && (
                <div className="fm-row">
                  <Field label={t('نوع سفارشی', 'Custom type')}>
                    <input
                      maxLength={50}
                      value={node.custom.type}
                      onChange={(e) => set({ ...node, custom: { ...node.custom!, type: e.target.value } })}
                    />
                  </Field>
                  <Field label={t('رنگ گره', 'Node color')}>
                    <input
                      type="color"
                      value={node.custom.color}
                      onChange={(e) => set({ ...node, custom: { ...node.custom!, color: e.target.value } })}
                    />
                  </Field>
                </div>
              )}
              {node.kind === 'decision' && (
                <Field label={t('سقف مبلغ به دلار', 'Amount limit in USD')}>
                  <input
                    type="number"
                    min={0}
                    step=".01"
                    value={node.thresholdCents / 100}
                    onChange={(e) =>
                      set({ ...node, thresholdCents: Math.round(Number(e.target.value) * 100) })
                    }
                  />
                </Field>
              )}
              {node.kind === 'condition' && (
                <>
                  <Field label={t('فیلد فرم شروع', 'Start field')}>
                    <select value={node.field} onChange={(e) => set({ ...node, field: e.target.value })}>
                      {input.map((f) => (
                        <option key={f.fieldId} value={f.fieldId}>
                          {f.label} · {f.fieldId}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('عملگر', 'Operator')}>
                    <select
                      dir="ltr"
                      value={node.operator}
                      onChange={(e) => set({ ...node, operator: e.target.value as typeof node.operator })}
                    >
                      {Object.entries(operators).map(([key, value]) => (
                        <option key={key} value={key}>
                          {key === 'contains' ? t('شامل', 'Contains') : value}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('مقدار مقایسه', 'Compare with')}>
                    <input
                      dir="auto"
                      maxLength={160}
                      value={node.value}
                      onChange={(e) => set({ ...node, value: e.target.value })}
                    />
                  </Field>
                </>
              )}
              {node.kind === 'action' && (
                <>
                  <Field label={t('افزونه', 'Integration')}>
                    <input dir="ltr" readOnly value={node.action} />
                  </Field>
                  {action?.fields.map((f) => (
                    <Field key={f.key} label={f.label[lang]}>
                      <textarea
                        dir="auto"
                        rows={3}
                        maxLength={1000}
                        value={Object.hasOwn(node.config, f.key) ? node.config[f.key] : ''}
                        onChange={(e) =>
                          set({ ...node, config: { ...node.config, [f.key]: e.target.value } })
                        }
                      />
                    </Field>
                  ))}
                  <small>
                    {t(
                      'تنها مقادیر عمومی را بنویسید. کلید اتصال روی سرور می‌ماند.',
                      'Enter public settings only. Credentials stay on the server.',
                    )}
                  </small>
                  <code dir="ltr">{input.map((f) => '{{' + f.fieldId + '}}').join('  ')}</code>
                </>
              )}
              <ApiSettings node={node} flow={flow} update={set} />
              <Field label={port.error}>
                <select value={fallback} onChange={(e) => route(e.target.value)}>
                  <option value="">{t('بدون مسیر جایگزین', 'No fallback')}</option>
                  {flow.nodes.filter((n) => n.id !== node.id && !isStart(n)).map((n) => (
                    <option key={n.id} value={n.id}>{n.label}</option>
                  ))}
                </select>
              </Field>
              {fallback && <small className="fm-hint">
                {t('در شبیه‌سازی، خطا آزمایش می‌شود. در اجرا، شکست عملیات یا API این مسیر را فعال می‌کند.',
                  'Simulation tests a failure here. In live runs this path handles action or API failures.')}
              </small>}
              <small className="fm-hint">
                {t('شناسه', 'ID')} · <bdi>{node.id}</bdi>
              </small>
            </>
          ) : (
            edge && (
              <>
                <Field label={t('برچسب مسیر', 'Path label')}>
                  <input
                    dir="auto"
                    maxLength={50}
                    placeholder={port[edge.port]}
                    value={edge.label ?? ''}
                    onChange={(e) => wire({ ...edge, label: e.target.value })}
                  />
                </Field>
                <Field label={t('مبدأ', 'Source')}>
                  <select
                    value={edge.from}
                    onChange={(e) => {
                      const n = flow.nodes.find((n) => n.id === e.target.value)!
                      wire({ ...edge, from: n.id, port: edge.port === 'error' ? 'error' : ports[n.kind][0] ?? 'error' })
                    }}
                  >
                    {flow.nodes
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                  </select>
                </Field>
                {from && (
                  <Field label={t('خروجی', 'Output')}>
                    <select
                      value={edge.port}
                      onChange={(e) => wire({ ...edge, port: e.target.value as Link['port'] })}
                    >
                      {ports[from.kind].map((p) => (
                        <option key={p} value={p}>
                          {port[p]}
                        </option>
                      ))}
                      <option value="error">{port.error}</option>
                    </select>
                  </Field>
                )}
                <Field label={t('مقصد', 'Destination')}>
                  <select value={edge.to} onChange={(e) => wire({ ...edge, to: e.target.value })}>
                    {flow.nodes
                      .filter((n) => !isStart(n))
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                  </select>
                </Field>
                {(['sourceSide', 'targetSide'] as const).map((end) => (
                  <Field
                    key={end}
                    label={end === 'sourceSide' ? t('سمت مبدأ', 'Source side') : t('سمت مقصد', 'Target side')}
                  >
                    <select
                      value={edge[end] ?? ''}
                      onChange={(e) => wire({ ...edge, [end]: e.target.value || undefined })}
                    >
                      <option value="">{t('خودکار', 'Automatic')}</option>
                      <option value="top">{t('بالا', 'Top')}</option>
                      <option value="bottom">{t('پایین', 'Bottom')}</option>
                    </select>
                  </Field>
                ))}
                <Field label={t('شکل اتصال', 'Line shape')}>
                  <select
                    value={edge.style ?? 'smoothstep'}
                    onChange={(e) => wire({ ...edge, style: e.target.value as Link['style'] })}
                  >
                    {Object.entries({
                      smoothstep: t('گوشه گرد', 'Rounded'),
                      default: t('منحنی', 'Curve'),
                      step: t('شکسته', 'Step'),
                      straight: t('مستقیم', 'Straight'),
                    }).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <label>
                  <input
                    type="checkbox"
                    checked={edge.animated ?? false}
                    onChange={(e) => wire({ ...edge, animated: e.target.checked })}
                  />{' '}
                  {t('حرکت روی مسیر', 'Animate path')}
                </label>
                <button
                  className="fm-btn"
                  onClick={() => {
                    if (canLink(flow, edge, target.edge)) insert(edge)
                    else fail(t('مسیر را اصلاح کنید.', 'Correct the connection first.'))
                  }}
                >
                  <Plus />
                  {t('افزودن گره و فرم روی مسیر', 'Insert a form step on this path')}
                </button>
              </>
            )
          )}
        </div>
      )}
      <div className="fm-footer">
        <button className="fm-btn danger" onClick={remove}>
          <Trash2 />
          {t('حذف', 'Delete')}
        </button>
        <button className="fm-btn" onClick={cancel}>
          {t('انصراف', 'Cancel')}
        </button>
        <button className="fm-btn primary" onClick={() => void commit()}>
          <Check />
          {t('ذخیره تغییرات', 'Save changes')}
        </button>
      </div>
    </Dialog>
  )
}
