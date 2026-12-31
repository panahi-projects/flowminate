'use client'
import { useState, useMemo, useEffect, type ReactNode } from 'react'
import { X, Pause, Play, StepForward, RotateCcw, Check, ChevronDown } from 'lucide-react'
import {
  advance,
  checkFlow,
  isStart,
  interpolate,
  validateAnswers,
  conditionMatches,
  cents,
  type Field,
  type Flow,
  type Answers,
  type Link,
} from '@flowminate/core'
import { useUI, IconButton, Field as Control, tone } from './shared.js'

export type Frame = { node: string; via?: string; changes: Record<string, unknown> }
function sample(f: Field, rtl: boolean) {
  if (f.options?.length) {
    const first = f.options.find((v) => typeof v === 'string' || !v.disabled)
    return String(typeof first === 'string' ? first : (first?.value ?? ''))
  }
  if (f.type === 'number') return f.fieldId === 'amount' ? '6850' : '85'
  if (f.type === 'email') return 'demo@example.com'
  if (f.type === 'url') return 'https://example.com'
  if (f.type === 'tel') return '09120000000'
  if (f.type === 'checkbox') return 'true'
  return rtl ? 'شرکت آفتاب' : 'Acme'
}
export function simulate(flow: Flow, values: Answers, choices: Record<string, 'approve' | 'reject'>) {
  const start = flow.nodes.find(isStart)!
  const input = validateAnswers(start, values)
  const frames: Frame[] = [{ node: start.id, changes: { status: 'started', input } }]
  let from: string = start.id
  let port: Link['port'] = 'next'
  for (let i = 0; i < flow.nodes.length; i++) {
    const result = advance(flow, input, from, port)
    for (const [j, key] of result.path.entries()) {
      if (j === 0) continue
      const step = flow.nodes.find((n) => n.id === key)!
      const previous = result.path[j - 1]!
      const prev = flow.nodes.find((n) => n.id === previous)!
      const taken =
        prev.kind === 'condition'
          ? conditionMatches(prev, input)
            ? 'yes'
            : 'no'
          : prev.kind === 'decision'
            ? cents(input.amount!) > prev.thresholdCents
              ? 'above'
              : 'otherwise'
            : prev.kind === 'action'
              ? 'next'
              : port
      const link = flow.edges.find((e) => e.from === previous && e.port === taken)!
      const changes: Record<string, unknown> = {}
      if (step.kind === 'condition' || step.kind === 'decision') {
        const field = step.kind === 'condition' ? step.field : 'amount'
        changes[field] = input[field] ?? ''
        changes.branch =
          step.kind === 'condition'
            ? conditionMatches(step, input)
              ? 'yes'
              : 'no'
            : cents(input.amount!) > step.thresholdCents
              ? 'above'
              : 'otherwise'
      } else if (step.kind === 'action') {
        changes.action = step.action
        changes.simulated = Object.fromEntries(
          Object.entries(step.config).map(([k, v]) => [k, interpolate(v, input)]),
        )
      } else if (step.kind === 'approval' || step.kind === 'task') {
        changes.status = 'pending'
        changes.decision = step.kind === 'task' ? 'complete' : (choices[key] ?? 'approve')
      } else {
        changes.status = result.status
        if (result.status === 'created') changes.project = 'demo-001'
      }
      frames.push({ node: key, via: previous + ':' + link.port, changes })
    }
    if (result.status !== 'pending') break
    from = result.stepId
    port = flow.nodes.find((n) => n.id === from)?.kind === 'task' ? 'next' : (choices[from] ?? 'approve')
  }
  for (const frame of frames) {
    const api = flow.nodes.find((n) => n.id === frame.node)?.api
    if (api)
      frame.changes.api = { operation: api.operation, path: api.path, inputs: api.inputs, simulated: true }
  }
  return frames
}
export function Simulation({
  flow,
  close,
  children,
}: {
  flow: Flow
  close?: () => void
  children?: (frames: Frame[], index: number) => ReactNode
}) {
  const { rtl, t, port, meta, num, error } = useUI()
  const start = flow.nodes.find(isStart)!
  const [data, update] = useState<Answers>(() =>
    Object.fromEntries(start.fields.map((f) => [f.fieldId, sample(f, rtl)])),
  )
  const [choices, choose] = useState<Record<string, 'approve' | 'reject'>>({})
  const [playing, play] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [index, move] = useState(0)
  const run = useMemo(() => {
    try {
      return { frames: simulate(flow, data, choices) }
    } catch (err) {
      return { frames: [], error: error(err) }
    }
  }, [flow, data, choices, error])
  const { frames } = run
  const last = index >= frames.length - 1
  useEffect(() => {
    if (!playing || last) return
    const timer = setTimeout(() => move((i) => i + 1), 1900 / speed)
    return () => clearTimeout(timer)
  }, [playing, index, last, speed])
  const frame = frames[index]
  const previous = frames[index - 1]
  const next = frames[index + 1]
  const reset = () => {
    move(0)
    play(false)
  }
  return (
    <>
      {children?.(frames, index)}
      <aside className="fm-side fm-simulation">
        <div className="fm-heading">
          <strong>{t('شبیه‌سازی', 'Simulation')}</strong>
          {close && (
            <IconButton title={t('بستن', 'Close')} onClick={close}>
              <X />
            </IconButton>
          )}
        </div>
        <div className="fm-stack">
          <span className="fm-hint">
            {t(
              'داده‌های نمونه در مرورگر اجرا می‌شوند. پیامی ارسال و رکوردی ثبت نمی‌شود.',
              'Runs locally with sample data. No messages or records are sent.',
            )}
          </span>
          <div className="fm-row">
            <IconButton
              className="primary"
              disabled={!frame}
              title={last ? t('از ابتدا', 'Replay') : playing ? t('مکث', 'Pause') : t('ادامه', 'Resume')}
              onClick={() => {
                if (last) move(0)
                play(last || !playing)
              }}
            >
              {last ? <RotateCcw /> : playing ? <Pause /> : <Play />}
            </IconButton>
            <IconButton
              title={t('گام بعد', 'Next step')}
              disabled={last}
              onClick={() => {
                play(false)
                move(index + 1)
              }}
            >
              <StepForward />
            </IconButton>
            <select
              className="fm-input"
              aria-label={t('سرعت', 'Speed')}
              dir="ltr"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            >
              {[0.5, 1, 2, 4].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
            <span dir="ltr">
              {num(frame ? index + 1 : 0)} / {num(frames.length)}
            </span>
          </div>
          <details
            onToggle={(e) => {
              if (e.currentTarget.open) play(false)
            }}
          >
            <summary>
              {t('ورودی و تصمیم‌ها', 'Inputs and decisions')} <ChevronDown size={16} />
            </summary>
            {start.fields.map((f) => (
              <Control key={f.fieldId} label={f.label}>
                <input
                  dir="auto"
                  value={data[f.fieldId]}
                  onChange={(e) => {
                    reset()
                    update({ ...data, [f.fieldId]: e.target.value })
                  }}
                />
              </Control>
            ))}
            {flow.nodes
              .filter((n) => n.kind === 'approval')
              .map((n) => (
                <Control label={n.label} key={n.id}>
                  <select
                    value={choices[n.id] ?? 'approve'}
                    onChange={(e) => {
                      reset()
                      choose({ ...choices, [n.id]: e.target.value as 'approve' | 'reject' })
                    }}
                  >
                    <option value="approve">{port.approve}</option>
                    <option value="reject">{port.reject}</option>
                  </select>
                </Control>
              ))}
          </details>
          {run.error && <span className="fm-error">{run.error}</span>}
          <div className="fm-trace">
            {frames.map((f, i) => {
              const n = flow.nodes.find((n) => n.id === f.node)!
              const { Icon, color } = meta(n.kind, n.kind === 'action' ? n.action : undefined)
              return (
                <button
                  key={n.id}
                  style={tone(color)}
                  aria-current={i === index ? 'step' : undefined}
                  onClick={() => {
                    play(false)
                    move(i)
                  }}
                >
                  <Icon size={17} />
                  {n.label}
                  {i < index && <Check size={16} />}
                </button>
              )
            })}
          </div>
          {frame && (
            <div aria-live="polite">
              <b>{t('تغییرات این گام', 'Step changes')}</b>
              <pre className="fm-json" dir="ltr">
                {JSON.stringify(
                  {
                    before: previous?.node ?? null,
                    current: frame.node,
                    ...frame.changes,
                    next: next?.node ?? null,
                  },
                  null,
                  2,
                )}
              </pre>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
export function Preview({ flow }: { flow: Flow }) {
  const { error } = useUI()
  try {
    checkFlow(flow)
  } catch (err) {
    return <div role="alert">{error(err)}</div>
  }
  return <Simulation flow={flow} />
}
