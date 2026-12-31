'use client'
import { useState, useMemo, useEffect, type ReactNode, type CSSProperties } from 'react'
import { Sun, Moon, Monitor, X, PanelLeft, PanelRight, RotateCcw, Check } from 'lucide-react'
import {
  UI,
  makeUI,
  useUI,
  IconButton,
  type I18nOptions,
  type ActionDefinition,
  type MenuAction,
  type Locale,
} from './shared.js'
export type Colors = { accent: string; canvas: string; panel: string; node: string; line: string }
type Mode = 'dark' | 'light' | 'system'
export type ThemeOptions = {
  mode?: Mode
  side?: 'right' | 'left'
  storageKey?: string
  dark?: Partial<Colors>
  light?: Partial<Colors>
}
export type StudioOptions = {
  theme?: ThemeOptions
  i18n?: I18nOptions | false
  actions?: ActionDefinition[]
  menuActions?: MenuAction[]
  apis?: import('./shared.js').ApiDefinition[]
}
type Prefs = Pick<ThemeOptions, 'mode' | 'side' | 'dark' | 'light'> & { lang?: Locale }
const palette = {
  dark: { accent: '#59e2bd', canvas: '#0e1522', panel: '#151f2f', node: '#1b293c', line: '#7792b5' },
  light: { accent: '#04755f', canvas: '#f2f6fb', panel: '#ffffff', node: '#ffffff', line: '#637f9e' },
}
const presets = ['#59e2bd', '#66abff', '#b59aff', '#ff99ab', '#ffbd6b', '#66dcea']
const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
function ink(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return r! * 0.2126 + g! * 0.7152 + b! * 0.0722 > 0.179 ? '#0a1824' : '#f0f5ff'
}
export type Appearance = { open: () => void; switchLanguage?: () => void }
export function Studio({
  theme,
  i18n,
  actions,
  menuActions,
  apis,
  children,
}: StudioOptions & { children: (appearance: Appearance) => ReactNode }) {
  const [prefs, set] = useState<Prefs>({})
  const [light, system] = useState(false)
  const [show, toggle] = useState(false)
  const key = theme?.storageKey ?? 'flowminate:appearance'
  const enabled = i18n !== false && i18n?.enabled !== false
  const options = i18n || {}
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: light)')
    const update = () => system(media.matches)
    update()
    media.addEventListener('change', update)
    try {
      set(JSON.parse(localStorage.getItem(key) ?? 'null') ?? {})
    } catch {
      set({})
    }
    return () => media.removeEventListener('change', update)
  }, [key])
  const update = (patch: Prefs) => {
    const next = { ...prefs, ...patch }
    set(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {}
  }
  const lang = enabled && (prefs.lang === 'en' || prefs.lang === 'fa') ? prefs.lang : (options.locale ?? 'fa')
  const ui = useMemo(
    () => makeUI(lang, actions, options.messages, menuActions, apis),
    [lang, actions, options.messages, menuActions, apis],
  )
  const mode = prefs.mode ?? theme?.mode ?? 'dark'
  const name = mode === 'light' || (mode === 'system' && light) ? 'light' : 'dark'
  const side = prefs.side ?? theme?.side ?? (ui.rtl ? 'left' : 'right')
  const colors = { ...palette[name] }
  for (const k of Object.keys(colors) as (keyof Colors)[]) {
    const value = prefs[name]?.[k] ?? theme?.[name]?.[k]
    if (hex(value)) colors[k] = value
  }
  const style = Object.fromEntries(
    Object.entries(colors).flatMap(([k, v]) => [
      ['--' + k, v],
      ['--' + k + '-ink', ink(v)],
    ]),
  ) as CSSProperties
  return (
    <UI.Provider value={ui}>
      <div className={'fm fm-' + name} style={style} dir={ui.rtl ? 'rtl' : 'ltr'} lang={lang}>
        {children({
          open: () => toggle((v) => !v),
          switchLanguage: enabled
            ? () => {
                const lang = ui.rtl ? 'en' : 'fa'
                update({ lang })
                options.onChange?.(lang)
              }
            : undefined,
        })}
        {show && (
          <AppearancePanel
            {...{ mode, side, colors, update }}
            change={(k, v) => update({ [name]: { ...prefs[name], [k]: v } })}
            reset={() => update({ [name]: undefined })}
            close={() => toggle(false)}
          />
        )}
      </div>
    </UI.Provider>
  )
}
function AppearancePanel({
  mode,
  side,
  colors,
  change,
  reset,
  update,
  close,
}: {
  mode: Mode
  side: string
  colors: Colors
  change: (k: keyof Colors, v: string) => void
  update: (patch: Prefs) => void
  reset: () => void
  close: () => void
}) {
  const { t } = useUI()
  const labels = {
    accent: t('رنگ اصلی', 'Accent'),
    canvas: t('بوم', 'Canvas'),
    node: t('گره‌ها', 'Nodes'),
    panel: t('پنل‌ها', 'Panels'),
    line: t('اتصال‌ها', 'Connections'),
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  return (
    <aside className={'fm-float fm-theme ' + side} aria-label={t('ظاهر', 'Appearance')}>
      <div className="fm-heading">
        <strong>{t('تنظیمات ظاهر', 'Appearance')}</strong>
        <IconButton
          title={t('انتقال پنل', 'Move panel')}
          onClick={() => update({ side: side === 'left' ? 'right' : 'left' })}
        >
          {side === 'left' ? <PanelRight /> : <PanelLeft />}
        </IconButton>
        <IconButton title={t('بستن', 'Close')} onClick={close}>
          <X />
        </IconButton>
      </div>
      <div className="fm-stack">
        <div className="fm-switch">
          {(
            [
              ['dark', Moon, t('تیره', 'Dark')],
              ['light', Sun, t('روشن', 'Light')],
              ['system', Monitor, t('سیستم', 'System')],
            ] as const
          ).map(([m, I, title]) => (
            <button key={m} aria-pressed={mode === m} onClick={() => update({ mode: m })}>
              <I />
              {title}
            </button>
          ))}
        </div>
        <div className="fm-swatches">
          {presets.map((c) => (
            <button key={c} title={c} style={{ background: c }} onClick={() => change('accent', c)}>
              {c === colors.accent && <Check size={16} />}
            </button>
          ))}
        </div>
        {(Object.keys(labels) as (keyof Colors)[]).map((k) => (
          <label key={k} className="fm-color">
            {labels[k]}
            <code>{colors[k]}</code>
            <input type="color" value={colors[k]} onChange={(e) => change(k, e.target.value)} />
          </label>
        ))}
        <button className="fm-btn" onClick={reset}>
          <RotateCcw />
          {t('بازنشانی رنگ‌ها', 'Reset colors')}
        </button>
      </div>
    </aside>
  )
}
