'use client'
import { Tag } from 'lucide-react'
import { Workspace, type MenuAction, type ActionDefinition } from '@flowminate/react'
const actions: ActionDefinition[] = [
  {
    id: 'crmTag',
    label: { fa: 'برچسب مشتری', en: 'CRM tag' },
    icon: Tag,
    color: '#ff90be',
    fields: [{ key: 'tag', label: { fa: 'برچسب', en: 'Tag' }, initial: 'VIP' }],
    render: (node) => <span className="fm-chip">{node.config.tag}</span>,
  },
]
const menuActions: MenuAction[] = [
  {
    id: 'animate',
    label: { fa: 'تغییر حالت انیمیشن', en: 'Toggle animation' },
    visible: (target) => target.kind === 'edge',
    run(target, flow) {
      if (target.kind === 'edge')
        return {
          ...flow,
          edges: flow.edges.map((edge) =>
            edge.from === target.edge.from && edge.port === target.edge.port
              ? { ...edge, animated: !edge.animated }
              : edge,
          ),
        }
    },
  },
]
export default function Page() {
  return (
    <Workspace
      baseUrl="/flows"
      draftKey="flowminate:local:demo:draft"
      initialProcessId="leads"
      actions={actions}
      menuActions={menuActions}
      apis={[
        { id: 'lookupCustomer', inputs: ['name'], outputs: ['customerId'] },
        {
          id: 'crm',
          inputs: ['customerId'],
          outputs: ['receipt'],
          paths: ['leads/create', 'contacts/update'],
        },
      ]}
      i18n={{ enabled: true, locale: 'fa' }}
      theme={{ mode: 'dark', storageKey: 'flowminate:demo:theme' }}
    />
  )
}
