'use client'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type ComponentType,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
} from 'react'
import {
  Bell,
  Send,
  MessageCircle,
  ClipboardCheck,
  ListTodo,
  FileText,
  FolderCheck,
  GitFork,
  CircleX,
  CircleCheck,
  X,
  Boxes,
  ClipboardList,
} from 'lucide-react'
import { FlowError, type Flow, type Step, type Link, type ActionStep } from '@flowminate/core'
export type Locale = 'fa' | 'en'
export type Translate = (fa: string, en: string) => string
export type I18nOptions = {
  enabled?: boolean
  locale?: Locale
  messages?: Partial<Record<Locale, Record<string, string>>>
  onChange?: (locale: Locale) => void
}
export type ContextTarget = { kind: 'canvas' } | { kind: 'node'; node: Step } | { kind: 'edge'; edge: Link }
export interface MenuAction {
  id: string
  label: Record<Locale, string>
  icon?: ComponentType<{ size?: number }>
  visible?: (target: ContextTarget) => boolean
  run: (target: ContextTarget, flow: Flow) => Flow | void
}
export interface ApiDefinition {
  id: string
  inputs: string[]
  outputs: string[]
  paths?: string[]
}
export interface ActionDefinition {
  id: string
  label: Record<Locale, string>
  icon?: ComponentType<{ size?: number }>
  color?: string
  fields: { key: string; label: Record<Locale, string>; initial?: string }[]
  render?: (step: ActionStep, locale: Locale) => ReactNode
  renderNode?: (step: ActionStep, locale: Locale) => ReactNode
}
const msg = { key: 'message', label: { fa: 'متن پیام', en: 'Message' } }
export const builtinActions: ActionDefinition[] = [
  {
    id: 'notification',
    label: { fa: 'اعلان داخلی', en: 'Notification' },
    icon: Bell,
    color: '#edac4d',
    fields: [msg],
  },
  { id: 'telegram', label: { fa: 'تلگرام', en: 'Telegram' }, icon: Send, color: '#48b6ff', fields: [msg] },
  {
    id: 'bale',
    label: { fa: 'پیام‌رسان بله', en: 'Bale' },
    icon: MessageCircle,
    color: '#1bc8ad',
    fields: [msg],
  },
]
export function makeUI(
  lang: Locale = 'fa',
  actions: ActionDefinition[] = [],
  overrides?: I18nOptions['messages'],
  menuActions: MenuAction[] = [],
  apis: ApiDefinition[] = [],
) {
  const rtl = lang === 'fa'
  const t: Translate = (fa, en) => overrides?.[lang]?.[en] ?? (rtl ? fa : en)
  const kinds = {
    start: [t('فرم شروع', 'Start form'), ClipboardList, '#52a0ff'],
    quote: [t('پیش‌فاکتور', 'Quotation'), FileText, '#589dff'],
    approval: [t('تأیید انسانی', 'Approval'), ClipboardCheck, '#aa8bff'],
    task: [t('وظیفه', 'Task'), ListTodo, '#ad88f8'],
    decision: [t('سقف مبلغ', 'Amount limit'), GitFork, '#efad49'],
    condition: [t('شرط', 'Condition'), GitFork, '#f5b64c'],
    action: [t('عملیات', 'Action'), Boxes, '#42bfbd'],
    project: [t('ساخت پروژه', 'Project'), FolderCheck, '#41d5ab'],
    reject: [t('رد درخواست', 'Reject'), CircleX, '#f97e94'],
    end: [t('پایان', 'End'), CircleCheck, '#52c8b0'],
  } as const
  const registry = [...actions, ...builtinActions.filter((a) => !actions.some((b) => a.id === b.id))]
  function meta(kind: Step['kind'], action?: string) {
    const [label, icon, color] = kinds[kind]
    const spec = registry.find((a) => a.id === action)
    return { title: spec?.label[lang] ?? label, Icon: spec?.icon ?? icon, color: spec?.color ?? color, spec }
  }
  const port: Record<Link['port'], string> = {
    error: t('هنگام خطا', 'On error'),
    next: t('ادامه', 'Next'),
    yes: t('بله', 'Yes'),
    no: t('خیر', 'No'),
    above: t('بالاتر', 'Above'),
    otherwise: t('سایر', 'Otherwise'),
    approve: t('تأیید', 'Approve'),
    reject: t('رد', 'Reject'),
  }
  const status = {
    pending: t('در انتظار بررسی', 'Pending'),
    created: t('پروژه ایجاد شد', 'Project created'),
    rejected: t('رد شد', 'Rejected'),
    completed: t('انجام شد', 'Completed'),
    simulated: t('شبیه‌سازی شد', 'Simulated'),
    queued: t('در صف', 'Queued'),
    processing: t('در حال اجرا', 'Running'),
    failed: t('ناموفق', 'Failed'),
    delivered: t('ارسال شد', 'Delivered'),
  }
  const number = new Intl.NumberFormat(lang)
  function error(err: unknown) {
    if (err instanceof FlowError) {
      const key = err.fieldId ? ' · ' + err.fieldId : ''
      if (err.code === 'fields')
        return t('مقدار، نوع یا شناسهٔ فیلد را بررسی کنید', 'Check the field type, identifier or value') + key
      if (err.code === 'graph')
        return (
          t(
            'خروجی‌های عادی را به پایان وصل کنید. مسیر خطا اختیاری است. شروع تکراری، حلقه و گره جدا مجاز نیست.',
            'Connect each regular output to an ending. Error paths are optional. Use one start and no cycles or isolated steps.',
          ) + key
        )
      if (err.code === 'amount')
        return t(
          'مبلغ باید مثبت و با حداکثر دو رقم اعشار باشد.',
          'Enter a positive amount with at most two decimals.',
        )
      return t('ساختار فرایند معتبر نیست.', 'Invalid workflow structure.') + key
    }
    if (err instanceof Error && err.name === 'Error') return err.message
    return t('درخواست انجام نشد. اتصال به سرور را بررسی کنید.', 'Request failed. Check your connection.')
  }
  return {
    lang,
    t,
    rtl,
    meta,
    menuActions,
    apis,
    registry,
    port,
    status,
    error,
    num: (n: number) => number.format(n),
  }
}
export const UI = createContext(makeUI())
export const useUI = () => useContext(UI)
export const tone = (color: string) => ({ '--tone': color }) as CSSProperties
export function IconButton({
  title,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      {...rest}
      className={'fm-icon ' + (rest.className ?? '')}
    >
      {children}
    </button>
  )
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const startedOnBackdrop = useRef(false)
  const { t } = useUI()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])

  function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false
    const { top, right, bottom, left } = event.currentTarget.getBoundingClientRect()
    const { clientX, clientY } = event
    return clientX < left || clientX >= right || clientY < top || clientY >= bottom
  }

  return (
    <dialog
      ref={ref}
      className={'fm-dialog' + (wide ? ' fm-wide' : '')}
      aria-label={title}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.button === 0 && isBackdrop(event)
      }}
      onClick={(event) => {
        const dismiss = startedOnBackdrop.current && isBackdrop(event)
        startedOnBackdrop.current = false
        if (dismiss) close()
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="fm-heading">
        <strong>{title}</strong>
        <IconButton title={t('بستن', 'Close')} onClick={close}>
          <X />
        </IconButton>
      </div>
      {children}
    </dialog>
  )
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="fm-field">
      <span>{label}</span>
      {children}
    </label>
  )
}
