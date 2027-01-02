'use client'
import { useState, useMemo, useEffect, type ReactNode } from 'react'
import { X, Pause, Play, StepForward, RotateCcw, Check, ChevronDown, AlertTriangle } from 'lucide-react'
import { checkFlow, isStart, type Answers, type Flow } from '@flowminate/core'
import { useUI, IconButton, Field as Control, tone } from './shared.js'
import { scenarios, samples, simulate, type Frame } from './scenarios.js'
import { SimulationForm } from './SimulationForm.js'
export type { Frame } from './scenarios.js'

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
  const [data, update] = useState<Answers>(() => samples(start, rtl))
  const [choices, choose] = useState<Record<string, 'approve' | 'reject'>>({})
  const [all, setAll] = useState(true)
  const [rank, setRank] = useState(0n)
  const [playing, play] = useState(true)
  const [stepping, step] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [index, move] = useState(0)
  const plan = useMemo(() => scenarios(flow), [flow])
  const total = all ? plan.count : 1n
  const run = useMemo(() => {
    try {
      return { frames: all ? plan.at(rank, rtl) : simulate(flow, data, choices, rtl) }
    } catch (err) {
      return { frames: [], error: error(err) }
    }
  }, [flow, data, choices, error, plan, rank, rtl, all])
  const { frames } = run
  const frame = frames[index]
  const node = flow.nodes.find((n) => n.id === frame?.node)
  const previous = frames[index - 1]
  const next = frames[index + 1]
  const last = !next && rank + 1n >= total
  const form = node && 'fields' in node && frame?.answers ? node : undefined
  const display = new Intl.NumberFormat(rtl ? 'fa' : 'en')
  function pause() {
    play(false)
    step(false)
  }
  function reset(nextRank = 0n) {
    step(false)
    move(0)
    setRank(nextRank)
  }
  function forward() {
    step(false)
    if (next) move(index + 1)
    else if (!last) reset(rank + 1n)
  }
  useEffect(() => {
    if (!playing || last || form || !frame) return
    const timer = setTimeout(forward, 1700 / speed)
    return () => clearTimeout(timer)
  }, [playing, last, form, frame, speed, rank, index])
  const failed = frame?.changes.status === 'failed'
  const forced = frames.some((f) => f.changes.forced)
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
          <div className="fm-sim-mode">
            <select
              className="fm-input"
              aria-label={t('حالت شبیه‌سازی', 'Simulation mode')}
              value={all ? 'all' : 'manual'}
              onChange={(e) => {
                const automatic = e.target.value === 'all'
                setAll(automatic)
                reset()
                play(automatic)
              }}
            >
              <option value="all">{t('همهٔ مسیرها', 'All paths')}</option>
              <option value="manual">{t('مسیر دلخواه', 'Custom path')}</option>
            </select>
            {all && (
              <bdi aria-live="polite">
                {t('مسیر', 'Path')} {display.format(rank + 1n)} / {display.format(total)}
              </bdi>
            )}
          </div>
          <div className="fm-row">
            <IconButton
              className="primary"
              disabled={!frame}
              title={last ? t('از ابتدا', 'Replay') : playing ? t('مکث', 'Pause') : t('ادامه', 'Resume')}
              onClick={() => {
                if (last) reset()
                step(false)
                play(last || !playing)
              }}
            >
              {last ? <RotateCcw /> : playing ? <Pause /> : <Play />}
            </IconButton>
            <IconButton
              title={t('گام بعد', 'Next step')}
              disabled={last || !frame || stepping}
              onClick={() => {
                play(false)
                if (form) step(true)
                else forward()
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
          {all && total > 1n && (
            <div className="fm-row">
              <button className="fm-btn" disabled={rank === 0n} onClick={() => reset(rank - 1n)}>
                {t('مسیر قبلی', 'Previous path')}
              </button>
              <button className="fm-btn" disabled={rank + 1n === total} onClick={() => reset(rank + 1n)}>
                {t('مسیر بعدی', 'Next path')}
              </button>
            </div>
          )}
          {forced && (
            <span className="fm-hint" role="status">
              {t(
                'دادهٔ منطبق پیدا نشد. شاخهٔ علامت‌دار به اجبار نمایش داده می‌شود.',
                'No matching sample found. The marked branch is forced for preview.',
              )}
            </span>
          )}
          {form && frame && (
            <SimulationForm
              key={rank + '-' + index}
              node={form}
              frame={frame}
              playing={playing || stepping}
              speed={speed}
              complete={forward}
              pause={pause}
            />
          )}
          {failed && (
            <strong className="fm-error" role="status">
              {t('خطای آزمایشی', 'Simulated failure')} · {node?.label} →{' '}
              {flow.nodes.find((n) => n.id === next?.node)?.label}
            </strong>
          )}
          {last && frame && (
            <strong role="status">
              {all ? t('پایان آخرین مسیر', 'Last path finished') : t('پایان مسیر', 'Path finished')}
            </strong>
          )}
          <span className="fm-hint">
            {t(
              'داده‌ها فقط در مرورگر پردازش می‌شوند. پیامی ارسال و رکوردی ثبت نمی‌شود.',
              'Local sample data only. No messages or records are sent.',
            )}
          </span>
          {!all && (
            <details open>
              <summary>
                {t('ورودی و تصمیم‌ها', 'Inputs and decisions')} <ChevronDown size={16} />
              </summary>
              {start.fields.map((f) => (
                <Control key={f.fieldId} label={f.label}>
                  <input
                    dir="auto"
                    value={data[f.fieldId]}
                    onChange={(e) => {
                      pause()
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
                        pause()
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
          )}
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
                    pause()
                    move(i)
                  }}
                >
                  <Icon size={17} />
                  {n.label}
                  {f.changes.status === 'failed' || f.changes.forced ? (
                    <AlertTriangle
                      size={16}
                      aria-label={f.changes.forced ? t('مسیر اجباری', 'Forced branch') : port.error}
                    />
                  ) : (
                    i < index && <Check size={16} />
                  )}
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
