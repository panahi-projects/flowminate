'use client'
import {Tag} from 'lucide-react'
import {Workspace,type ActionDefinition} from '@flowminate/react'
const actions:ActionDefinition[]=[{id:'crmTag',label:{fa:'برچسب مشتری',en:'CRM tag'},icon:Tag,color:'#ff90be',fields:[{key:'tag',label:{fa:'برچسب',en:'Tag'},initial:'VIP'}],render:node=><span className="fm-chip">{node.config.tag}</span>}]
export default function Page(){return <Workspace baseUrl="/flows" draftKey="flowminate:local:demo:draft" initialProcessId="leads" actions={actions} i18n={{enabled:true,locale:'fa'}} theme={{mode:'dark',storageKey:'flowminate:demo:theme'}}/>}
