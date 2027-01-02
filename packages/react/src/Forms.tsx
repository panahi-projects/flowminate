'use client'
import { useState } from 'react'
import type { FormDataCollectionType, CustomProviderType } from 'react-forminate'
import { FormRenderer } from 'react-forminate-builder'
import { validateAnswers, validateDecision, type FormStep, type Answers } from '@flowminate/core'
import { useUI } from './shared.js'
export { Preview } from './Simulation.js'

export function schemaFor(node: FormStep): FormDataCollectionType {
  const columns = node.columns ?? 12
  return {
    formId: node.id,
    fields: node.fields.map((f) => ({
      ...f,
      gridColumn: f.gridColumn ?? columns,
      ...(f.type === 'number' ? { step: 0.01 } : {}),
    })),
    options: {
      layout: {
        layoutType: 'grid',
        layoutConfig: {
          gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))',
          columnGap: '18px',
          rowGap: '18px',
        },
      },
    },
  } as FormDataCollectionType
}
export function Entry({
  node,
  submit,
  label,
  initialChoice = 'approve',
  provider,
  onInvalid,
}: {
  node: FormStep
  initialChoice?: 'approve' | 'reject'
  provider?: CustomProviderType
  onInvalid?: () => void
  submit: (answers: Answers, choice: 'approve' | 'reject') => Promise<void> | void
  label: string
}) {
  const [failure, set] = useState('')
  const [busy, lock] = useState(false)
  const [choice, choose] = useState(initialChoice)
  const { t, error, port, lang } = useUI()
  const schema = schemaFor(node)
  return (
    <div className="fm-entry">
      {node.kind === 'approval' && (
        <fieldset className="fm-choices">
          <legend>{t('تصمیم', 'Decision')}</legend>
          {(['approve', 'reject'] as const).map((k) => (
            <label key={k}>
              <input type="radio" checked={choice === k} onChange={() => choose(k)} />
              {port[k]}
            </label>
          ))}
        </fieldset>
      )}
      <FormRenderer
        customProvider={provider}
        locale={lang}
        formData={{
          ...schema,
          options: {
            ...schema.options,
            submit: { text: label, loadingText: t('در حال ثبت…', 'Saving…'), className: 'fm-btn primary' },
          },
        }}
        isLoading={busy}
        allowedOrigins={[]}
        onSubmit={async (raw, valid) => {
          if (busy) return
          if (!valid) {
            onInvalid?.()
            return set(t('فیلدهای ضروری را تکمیل کنید.', 'Complete the required fields.'))
          }
          set('')
          try {
            const answers =
              node.kind === 'approval' ? validateDecision(node, raw, choice) : validateAnswers(node, raw)
            lock(true)
            await submit(answers, choice)
          } catch (err) {
            onInvalid?.()
            set(error(err))
          } finally {
            lock(false)
          }
        }}
      />
      {failure && (
        <div className="fm-error" role="alert">
          {failure}
        </div>
      )}
    </div>
  )
}
