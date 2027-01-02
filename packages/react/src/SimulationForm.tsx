'use client'
import { createContext, useContext, useEffect, useRef } from 'react'
import { FormProvider, useFormActions, type FormProviderType } from 'react-forminate'
import type { FormStep } from '@flowminate/core'
import type { Frame } from './scenarios.js'
import { Entry } from './Forms.js'
import { useUI } from './shared.js'

type Playback = {
  node: FormStep
  frame: Frame
  playing: boolean
  speed: number
  complete: () => void
  pause: () => void
}
const PlaybackContext = createContext<Playback | null>(null)

function FillFields({ children }: Pick<FormProviderType, 'children'>) {
  const { node, frame, playing, speed } = useContext(PlaybackContext)!
  const { setValue } = useFormActions()
  const ref = useRef<HTMLDivElement>(null)
  const cursor = useRef(0)
  useEffect(() => {
    if (!playing) return
    let timer: ReturnType<typeof setTimeout>
    const fill = () => {
      const field = node.fields[cursor.current]
      if (!field) {
        ref.current?.querySelector('form')?.requestSubmit()
        return
      }
      const value = frame.answers![field.fieldId] ?? ''
      setValue(field.fieldId, field.type === 'checkbox' ? value === 'true' : value)
      cursor.current++
      timer = setTimeout(fill, (cursor.current === node.fields.length ? 850 : 380) / speed)
    }
    timer = setTimeout(fill, 400 / speed)
    return () => clearTimeout(timer)
  }, [node, frame, playing, speed, setValue])
  return <div ref={ref}>{children}</div>
}

function SimulationProvider(props: FormProviderType) {
  return (
    <FormProvider {...props}>
      <FillFields>{props.children}</FillFields>
    </FormProvider>
  )
}

export function SimulationForm(props: Playback) {
  const { t } = useUI()
  const { node, frame, complete, pause } = props
  return (
    <section className="fm-simulation-form" aria-label={node.label}>
      <strong>{node.label}</strong>
      <PlaybackContext.Provider value={props}>
        <div inert>
          <Entry
            node={node}
            provider={SimulationProvider}
            initialChoice={frame.choice}
            label={t('ثبت آزمایشی', 'Simulate submission')}
            onInvalid={pause}
            submit={(answers, choice) => {
              if (
                JSON.stringify(answers) !== JSON.stringify(frame.answers) ||
                choice !== (frame.choice ?? 'approve')
              )
                throw new Error(
                  t('داده‌های فرم با مسیر یکسان نیست.', 'The form data does not match this path.'),
                )
              complete()
            }}
          />
        </div>
      </PlaybackContext.Provider>
    </section>
  )
}
