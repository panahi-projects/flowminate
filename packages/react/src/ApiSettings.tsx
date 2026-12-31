'use client'
import type { ApiCall, Flow, Step } from '@flowminate/core'
import { isStart } from '@flowminate/core'
import { Field, useUI, type ApiDefinition } from './shared.js'

export function apiDefaults(spec: ApiDefinition): ApiCall {
  return {
    operation: spec.id,
    path: spec.paths?.[0],
    inputs: Object.fromEntries(spec.inputs.map((key) => [key, ''])),
  }
}
export function ApiSettings({
  node,
  flow,
  update,
}: {
  node: Step
  flow: Flow
  update: (next: Step) => void
}) {
  const { apis, t } = useUI()
  const api = node.api
  if (!apis.length && !api) return null
  const operation = apis.find((spec) => spec.id === api?.operation)
  const available = new Set<string>()
  const queue = [node.id]
  while (queue.length) {
    const to = queue.pop()
    for (const link of flow.edges) {
      if (link.to === to && !available.has(link.from)) {
        available.add(link.from)
        queue.push(link.from)
      }
    }
  }
  const input = flow.nodes.find(isStart)?.fields.map((f) => f.fieldId) ?? []
  const refs = flow.nodes
    .filter((n) => available.has(n.id) && n.api)
    .flatMap((n) => apis.find((a) => a.id === n.api?.operation)?.outputs.map((key) => n.id + '.' + key) ?? [])
  const required = node.kind === 'action' && node.action === 'api'
  return (
    <>
      <Field label={t('عملیات API', 'API operation')}>
        <select
          dir="ltr"
          value={api?.operation ?? ''}
          onChange={(e) => {
            const spec = apis.find((a) => a.id === e.target.value)
            update({ ...node, api: spec ? apiDefaults(spec) : undefined })
          }}
        >
          {!required && <option value="">{t('غیرفعال', 'None')}</option>}
          {api && !operation && (
            <option disabled value={api.operation}>
              {api.operation}
            </option>
          )}
          {apis.map((a) => (
            <option key={a.id} value={a.id}>
              {a.id}
            </option>
          ))}
        </select>
      </Field>
      {api && (
        <>
          {operation?.paths && (
            <Field label={t('مسیر مجاز', 'Approved path')}>
              <select
                dir="ltr"
                value={api.path ?? ''}
                onChange={(e) => update({ ...node, api: { ...api, path: e.target.value } })}
              >
                {operation.paths.map((path) => (
                  <option key={path}>{path}</option>
                ))}
              </select>
            </Field>
          )}
          {Object.keys(api.inputs).map((key) => (
            <Field key={key} label={key}>
              <input
                dir="auto"
                value={api.inputs[key]}
                maxLength={1000}
                list={'refs-' + node.id}
                onChange={(e) =>
                  update({ ...node, api: { ...api, inputs: { ...api.inputs, [key]: e.target.value } } })
                }
              />
            </Field>
          ))}
          <datalist id={'refs-' + node.id}>
            {[...input, ...refs].map((k) => (
              <option value={'{{' + k + '}}'} key={k} />
            ))}
          </datalist>
          <small>{t('خروجی برای گام بعد', 'Outputs for later steps')}</small>
          <code dir="ltr">{operation?.outputs.map((k) => '{{' + node.id + '.' + k + '}}').join('  ')}</code>
        </>
      )}
      {refs.length > 0 && (
        <small>
          {t('نتیجه گام‌های قبلی', 'Upstream outputs')}{' '}
          <bdi dir="ltr">{refs.map((k) => '{{' + k + '}}').join(' ')}</bdi>
        </small>
      )}
    </>
  )
}
