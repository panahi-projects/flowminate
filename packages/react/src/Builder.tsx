'use client'
import { useState, type MutableRefObject } from 'react'
import { FormBuilder, type Schema } from 'react-forminate-builder'
import { step, type FormStep } from '@flowminate/core'
import { useUI, type Translate } from './shared.js'
import { schemaFor } from './Forms.js'

export function readForm(node: FormStep, schema: Schema, t: Translate): FormStep {
  const layout = schema.options?.layout
  const columns = Number(
    String(layout?.layoutConfig?.gridTemplateColumns).match(/repeat\(\s*(\d+)/)?.[1] ?? node.columns ?? 12,
  )
  if (
    schema.fields.some(
      (f) =>
        f.visibility ||
        (Array.isArray(f.validation) && f.validation.length) ||
        f.disabled ||
        f.fields?.length,
    ) ||
    layout?.layoutType !== 'grid'
  )
    throw new Error(
      t(
        'چیدمان شبکه‌ای را حفظ کنید. گروه، شرط نمایش و اعتبارسنجی سفارشی پشتیبانی نمی‌شوند.',
        'Keep the grid layout. Nested fields, visibility rules and custom validators are unsupported.',
      ),
    )
  const fields = schema.fields.map((f) =>
    Object.fromEntries(
      Object.entries(f).filter(
        ([key, value]) =>
          value != null &&
          [
            'fieldId',
            'label',
            'type',
            'required',
            'placeholder',
            'description',
            'options',
            'rows',
            'gridColumn',
            'gridRow',
          ].includes(key),
      ),
    ),
  )
  const parsed = step.safeParse({ ...node, fields, columns })
  if (
    !parsed.success ||
    !('fields' in parsed.data) ||
    new Set(fields.map((f) => f.fieldId)).size !== fields.length
  )
    throw new Error(
      t(
        'نوع فیلد، شناسهٔ لاتین یکتا و عرض ستون‌ها را بررسی کنید.',
        'Check the supported fields, unique Latin IDs and column widths.',
      ),
    )
  if (node.kind === 'approval' && !fields.some((f) => f.fieldId === 'note' && f.type === 'textarea'))
    throw new Error(t('فیلد چندخطی note برای علت رد ضروری است.', 'Keep the note textarea for rejections.'))
  if (
    node.kind === 'quote' &&
    (!fields.some((f) => f.fieldId === 'amount' && f.required && f.type === 'number') ||
      !fields.some((f) => f.fieldId === 'customer' && f.required && f.type === 'text'))
  )
    throw new Error(t('مبلغ و مشتری الزامی‌اند.', 'Keep the required amount and customer fields.'))
  return parsed.data
}
export default function Builder({
  node,
  data,
  apply,
}: {
  node: FormStep
  data: MutableRefObject<Schema | undefined>
  apply: () => void
}) {
  const { lang, t } = useUI()
  const [initial] = useState(() => schemaFor(node))
  return (
    <div className="fm-builder">
      <p className="fm-hint">
        {t(
          'برای تغییر اندازه، فیلد را انتخاب کنید و دستگیرهٔ کناری آن را بکشید. انواع قابل ذخیره',
          'Select a field and drag its side handle to resize. Supported types',
        )}{' '}
        · <bdi>text, number, textarea, email, tel, url, select, radio, checkbox</bdi>
      </p>
      <FormBuilder
        locale={lang}
        defaultValue={initial}
        enablePreviewRequests={false}
        onChange={(schema) => {
          data.current = schema
        }}
        onSave={(schema) => {
          data.current = schema
          apply()
        }}
      />
    </div>
  )
}
