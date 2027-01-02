'use client'
import { useState, useRef, useEffect, useMemo, useCallback, type MouseEvent } from 'react'
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  MiniMap,
  Handle,
  Position,
  useNodesState,
  useUpdateNodeInternals,
  useReactFlow,
  useViewport,
  MarkerType,
  type Node,
  type NodeProps,
  type Connection,
  type Edge,
} from '@xyflow/react'
import {
  Plus,
  Minus,
  Scan,
  Hand,
  MousePointer2,
  Workflow,
  Ellipsis,
  Check,
  AlertTriangle,
  Pencil,
  Copy,
  Trash2,
  Search,
  X,
  GripVertical,
  SquareDashedMousePointer,
  ArrowUpRight,
  Repeat2,
  Map as MapIcon,
} from 'lucide-react'
import { isStart, ports, type Flow, type Link, type Step } from '@flowminate/core'
import { useUI, tone, IconButton, type ContextTarget } from './shared.js'
import { Properties, canLink, edgeKey, operators, validateDraft, type Target } from './Properties.js'
import { apiDefaults } from './ApiSettings.js'
import type { Frame } from './Simulation.js'

type Point = { x: number; y: number }
type CanvasNode = Node<
  {
    step: Step
    vertical: boolean
    hint?: string
    active?: boolean
    done?: boolean
    failed?: boolean
    menu: (e: MouseEvent, step: Step) => void
  },
  'step'
>
const options = { padding: { x: 48, top: 54, bottom: 92 }, maxZoom: 1.13 }
const shortMotion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320)
function visualPorts(node: Step) {
  return node.kind === 'condition'
    ? (['yes', 'no'] as const)
    : node.kind === 'decision'
      ? (['above', 'otherwise'] as const)
      : ports[node.kind]
}
function branchColor(p: Link['port']) {
  if (p === 'error') return '#ed5261'
  return p === 'next'
    ? 'var(--line)'
    : p === 'reject'
      ? '#e4778f'
      : p === 'no' || p === 'otherwise'
        ? '#e3a654'
        : '#35be9a'
}
function Card({ data: { step: n, menu, vertical, hint, active, done, failed } }: NodeProps<CanvasNode>) {
  const { t, rtl, meta, lang, num, port } = useUI()
  const { title, Icon, color, spec } = meta(n.kind, n.kind === 'action' ? n.action : undefined)
  const updateHandles = useUpdateNodeInternals()
  useEffect(() => updateHandles(n.id), [n.id, n.kind, rtl, vertical, updateHandles])
  const outputs = visualPorts(n)
  const terminal = outputs.length === 0
  return (
    <div
      dir={rtl ? 'rtl' : 'ltr'}
      style={tone(n.custom?.color ?? color)}
      className={[
        'fm-card',
        n.kind,
        terminal ? 'terminal' : '',
        active ? 'is-current' : done ? 'done' : '',
        failed ? 'fm-failed' : '',
      ].join(' ')}
    >
      {!isStart(n) && (
        <>
          <Handle
            id="in"
            type="target"
            position={vertical ? Position.Top : rtl ? Position.Right : Position.Left}
            style={vertical ? { left: '24%' } : undefined}
          />
          {([Position.Top, Position.Bottom] as const).map((side) => (
            <Handle
              key={side}
              type="target"
              position={side}
              id={side}
              title={t('ورودی', 'Input')}
              className="fm-extra-port"
              style={{ left: '36%' }}
            />
          ))}
        </>
      )}
      {n.kind === 'action' && spec?.renderNode ? (
        <div className="fm-custom-content">
          {spec.renderNode(n, lang)}
          <IconButton
            title={t('گزینه‌ها', 'Options')}
            className="nodrag"
            onClick={(e) => {
              e.stopPropagation()
              menu(e, n)
            }}
          >
            <Ellipsis />
          </IconButton>
        </div>
      ) : (
        <>
          <div className="fm-card-row">
            <span className="fm-glyph">
              <Icon size={22} />
            </span>
            <div className="fm-card-title">
              <span>{n.custom?.type ?? title}</span>
              <strong title={n.label}>{n.label}</strong>
            </div>
            {failed ? (
              <AlertTriangle className="fm-check" size={17} aria-label={port.error} />
            ) : done ? (
              <Check className="fm-check" size={17} />
            ) : (
              <IconButton
                title={t('گزینه‌ها', 'Options') + ' · ' + n.label}
                className="nodrag"
                onClick={(e) => {
                  e.stopPropagation()
                  menu(e, n)
                }}
              >
                <Ellipsis />
              </IconButton>
            )}
          </div>
          {!terminal && (
            <div className="fm-card-foot">
              {isStart(n) ? (
                <>
                  {n.fields.slice(0, 2).map((f) => (
                    <span className="fm-chip" key={f.fieldId}>
                      {f.label}
                    </span>
                  ))}
                  {n.fields.length > 2 && <span dir="ltr">+{num(n.fields.length - 2)}</span>}
                </>
              ) : n.kind === 'approval' || n.kind === 'task' ? (
                <>
                  <span className="fm-avatar">{n.label.trim()[0]}</span>
                  {t('فرم بررسی', 'Review form')}
                  <span className="fm-count">
                    {num(n.fields.length)} {t('فیلد', n.fields.length === 1 ? 'field' : 'fields')}
                  </span>
                </>
              ) : n.kind === 'condition' || n.kind === 'decision' ? (
                <>
                  <span>{hint}</span>
                  <bdi dir="ltr" className="fm-op">
                    {n.kind === 'condition'
                      ? (n.operator === 'contains' ? t('شامل', 'contains') : operators[n.operator]) +
                        ' ' +
                        n.value
                      : '> ' + num(n.thresholdCents / 100)}
                  </bdi>
                </>
              ) : (
                n.kind === 'action' && (
                  <>
                    {spec?.render ? (
                      spec.render(n, lang)
                    ) : (
                      <>
                        <ArrowUpRight size={15} />
                        <span>
                          {n.config.message ?? Object.values(n.config)[0] ?? n.api?.operation ?? n.action}
                        </span>
                      </>
                    )}
                  </>
                )
              )}
            </div>
          )}
        </>
      )}
      {([Position.Top, Position.Bottom] as const).map((side) => (
        <Handle
          key={'error:' + side}
          id={'error:' + side}
          type="source"
          position={side}
          title={port.error}
          className="fm-extra-port"
          style={{ left: '12%', background: branchColor('error') }}
        />
      ))}
      <Handle
        id="error"
        type="source"
        position={vertical ? Position.Bottom : rtl ? Position.Left : Position.Right}
        title={port.error}
        style={{
          [vertical ? 'left' : 'top']: vertical ? '72%' : outputs.length === 1 ? '80%' : '50%',
          background: branchColor('error'),
        }}
      />
      {([Position.Top, Position.Bottom] as const).flatMap((side) =>
        outputs.map((p, i) => (
          <Handle
            key={side + p}
            type="source"
            position={side}
            id={p + ':' + side}
            title={t('خروجی', 'Output') + ' · ' + p}
            className="fm-extra-port"
            style={{ left: i ? '82%' : '63%', background: p === 'next' ? 'var(--tone)' : branchColor(p) }}
          />
        )),
      )}
      {outputs.map((p, i) => (
        <Handle
          key={p}
          id={p}
          type="source"
          title={p}
          position={vertical ? Position.Bottom : rtl ? Position.Left : Position.Right}
          style={{
            [vertical ? 'left' : 'top']: vertical
              ? i
                ? '93%'
                : '51%'
              : outputs.length === 1
                ? '50%'
                : i
                  ? '74%'
                  : '26%',
            background: p === 'next' ? 'var(--tone)' : branchColor(p),
          }}
        />
      ))}
    </div>
  )
}
const types = { step: Card }
type Props = {
  flow: Flow
  change: (flow: Flow) => void
  library: boolean
  show: (flag: boolean) => void
  frames?: Frame[]
  index?: number
  fail: (msg: string) => void
  rename: () => void
  locked: boolean
}
export function arrange(flow: Flow) {
  const ranks = new Map(flow.nodes.map((n) => [n.id, 0]))
  for (let pass = 0; pass < flow.nodes.length; pass++) {
    let changed = false
    for (const e of flow.edges) {
      const next = (ranks.get(e.from) ?? 0) + 1
      if (next > (ranks.get(e.to) ?? 0) && next < flow.nodes.length) {
        ranks.set(e.to, next)
        changed = true
      }
    }
    if (!changed) break
  }
  const cols = new Map<number, string[]>()
  for (const n of flow.nodes) {
    const i = ranks.get(n.id)!
    cols.set(i, [...(cols.get(i) ?? []), n.id])
  }
  const max = Math.max(...Array.from(cols.values(), (v) => v.length))
  return {
    ...flow,
    nodes: flow.nodes.map((n) => {
      const i = ranks.get(n.id)!
      const col = cols.get(i)!
      return {
        ...n,
        x: Math.round(i * Math.min(342, 4800 / Math.max(1, cols.size - 1))),
        y: Math.round((col.indexOf(n.id) + (max - col.length) / 2) * Math.min(190, 4800 / max)),
      }
    }),
  }
}
const bound = (x: number) => Math.max(-5000, Math.min(5000, Math.round(x)))
type Menu = Point & { target?: Target }
function Canvas({ flow, change, library, show, frames, index = 0, fail, rename, locked }: Props) {
  const { rtl, t, meta, registry, port, lang, menuActions, error, apis } = useUI()
  const { fitView, screenToFlowPosition, zoomIn, zoomOut } = useReactFlow()
  const [pan, hand] = useState(false)
  const [map, showMap] = useState(true)
  const [selection, setSelection] = useState<string[]>([])
  const selected = selection.length === 1 ? selection[0]! : ''
  const select = useCallback((id: string) => setSelection(id ? [id] : []), [])
  const [candidates, offer] = useState<string[]>([])
  function pick(e: MouseEvent, id: string) {
    offer([])
    if (e.ctrlKey || e.metaKey)
      setSelection((ids) => (ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]))
    else select(id)
  }
  function pickEdge(e: MouseEvent, id: string) {
    pick(e, id)
    if (e.ctrlKey || e.metaKey) return
    const paths = document.elementsFromPoint(e.clientX, e.clientY)
    const hits = flow.edges.filter((link) =>
      paths.some(
        (path) =>
          path.closest('.react-flow__edge')?.getAttribute('data-testid') === 'rf__edge-' + edgeKey(link),
      ),
    )
    if (hits.length > 1) offer(hits.map(edgeKey))
  }
  const marquee = useRef<Point | null>(null)
  function selectArea(event: MouseEvent) {
    const start = marquee.current
    marquee.current = null
    if (!start || !ref.current) return
    const left = Math.min(start.x, event.clientX),
      top = Math.min(start.y, event.clientY)
    const right = Math.max(start.x, event.clientX),
      bottom = Math.max(start.y, event.clientY)
    if (right - left < 3 && bottom - top < 3) return
    const hits: string[] = []
    for (const node of ref.current.querySelectorAll<HTMLElement>('.react-flow__node[data-id]')) {
      const box = node.getBoundingClientRect()
      if (box.right >= left && box.left <= right && box.top <= bottom && box.bottom >= top)
        hits.push(node.dataset.id!)
    }
    for (const path of ref.current.querySelectorAll<SVGPathElement>('.react-flow__edge-path')) {
      const key = path.closest('.react-flow__edge')?.getAttribute('data-testid')?.slice('rf__edge-'.length)
      const matrix = path.getScreenCTM()
      if (!key || !matrix) continue
      const length = path.getTotalLength()
      const steps = Math.min(800, Math.max(1, Math.ceil(length / 5)))
      for (let i = 0; i <= steps; i++) {
        const p = path.getPointAtLength((length * i) / steps).matrixTransform(matrix)
        if (p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) {
          hits.push(key)
          break
        }
      }
    }
    setSelection((old) => (event.ctrlKey || event.metaKey ? [...new Set([...old, ...hits])] : hits))
    offer([])
  }
  const [menu, open] = useState<Menu>()
  const [edit, inspect] = useState<Target>()
  const [pendingFlow, stage] = useState<Flow>()
  function closeEditor() {
    inspect(undefined)
    stage(undefined)
  }
  const [pending, place] = useState<Point>()
  const [search, query] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const direction = rtl ? -1 : 1
  const [portrait, narrow] = useState(false)
  const legacy = flow.nodes.some((n) => n.kind === 'quote') && flow.nodes.every((n) => Math.abs(n.x) <= 350)
  const transpose = portrait && !legacy
  const vertical = portrait || legacy
  const toModel = (p: Point) => (transpose ? { x: p.y / 0.64, y: p.x } : { x: p.x * direction, y: p.y })
  const fitParams = portrait ? { ...options, padding: { x: 14, top: 16, bottom: frames ? 16 : 68 } } : options
  const fit = useCallback(() => {
    requestAnimationFrame(() => {
      if (ref.current) void fitView({ ...fitParams, duration: shortMotion() })
    })
  }, [fitView, portrait, legacy, rtl, !!frames])
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const observer = new ResizeObserver(() => {
      if (ref.current !== canvas) return
      narrow(canvas.clientWidth < 620)
      fit()
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [fit, rtl])
  const context = useCallback(
    (e: MouseEvent | globalThis.MouseEvent, target?: Target) => {
      e.preventDefault()
      if (locked) return
      open({ x: e.clientX, y: e.clientY, target })
      select(target?.node?.id ?? (target?.edge ? edgeKey(target.edge) : ''))
    },
    [locked],
  )
  const start = flow.nodes.find(isStart)
  const items = useMemo(
    () =>
      flow.nodes.map((n): CanvasNode => ({
        id: n.id,
        position: transpose ? { x: n.y, y: n.x * 0.64 } : { x: direction * n.x, y: n.y },
        type: 'step',
        selected: selection.includes(n.id),
        ariaLabel: n.label,
        data: {
          step: n,
          vertical,
          active: frames?.[index]?.node === n.id,
          done: frames?.slice(0, index).some((f) => f.node === n.id),
          failed: frames?.slice(0, index + 1).some((f) => f.node === n.id && f.changes.status === 'failed'),
          menu: (e, node) => context(e, { node }),
          hint:
            n.kind === 'condition'
              ? (start?.fields.find((f) => f.fieldId === n.field)?.label ?? n.field)
              : t('مبلغ', 'Amount'),
        },
      })),
    [flow.nodes, direction, vertical, transpose, selection, frames, index, context, start, t],
  )
  const [nodes, setNodes, onNodesChange] = useNodesState(items)
  useEffect(() => {
    setNodes((previous) => {
      const dimensions = new Map(previous.map((n) => [n.id, n.measured]))
      return items.map((n) => ({ ...n, measured: dimensions.get(n.id) }))
    })
  }, [items, setNodes])
  const [hovered, hover] = useState('')
  const edges = useMemo(
    () =>
      flow.edges.map((e): Edge => {
        const id = edgeKey(e),
          active = frames?.[index]?.via === id,
          chosen = selection.includes(id) || id === hovered
        const played = frames?.slice(0, index).some((f) => f.via === id)
        const stroke = chosen || ((active || played) && e.port !== 'error') ? 'var(--accent)' : branchColor(e.port)
        return {
          id,
          source: e.from,
          target: e.to,
          sourceHandle: e.sourceSide ? e.port + ':' + e.sourceSide : e.port,
          targetHandle: e.targetSide ?? 'in',
          type: e.style ?? 'smoothstep',
          label: e.label || (e.port === 'next' ? '' : port[e.port]),
          selected: selection.includes(id),
          animated: active || (!frames && e.animated),
          interactionWidth: 26,
          style: {
            stroke,
            strokeWidth: active || chosen ? 3 : 1.9,
            opacity: frames && !active && !played ? 0.37 : 1,
          },
          labelStyle: { fill: stroke, fontSize: 12, fontWeight: 700 },
          labelBgStyle: { fill: 'var(--canvas)', stroke, strokeOpacity: 0.34 },
          labelBgPadding: [8, 4],
          labelBgBorderRadius: 7,
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke },
          ariaLabel: e.label || port[e.port],
        }
      }),
    [flow.edges, frames, selection, index, hovered, port],
  )
  const find = (id: string): Target | undefined => {
    const node = flow.nodes.find((n) => n.id === id)
    const edge = flow.edges.find((e) => edgeKey(e) === id)
    return node ? { node } : edge ? { edge } : undefined
  }
  const target = find(selected)
  function removeSelection() {
    change({
      ...flow,
      nodes: flow.nodes.filter((n) => !selection.includes(n.id)),
      edges: flow.edges.filter((e) => ![e.from, e.to, edgeKey(e)].some((id) => selection.includes(id))),
    })
    select('')
  }
  function moveGroup(moved: CanvasNode[]) {
    if (locked || !moved.length) return
    const positions = new Map(moved.map((n) => [n.id, toModel(n.position)]))
    change({
      ...flow,
      nodes: flow.nodes.map((n) => {
        const p = positions.get(n.id)
        return p ? { ...n, x: bound(p.x), y: bound(p.y) } : n
      }),
    })
  }
  function remove(item: Target) {
    if (locked) return
    const id = item.node?.id
    change({
      ...flow,
      nodes: flow.nodes.filter((n) => n.id !== id),
      edges: flow.edges.filter((e) => e !== item.edge && e.from !== id && e.to !== id),
    })
    select('')
    inspect(undefined)
  }
  function connect(c: Connection, old?: Link) {
    if (locked) return
    const [port, side] = c.sourceHandle?.split(':') ?? []
    const edge: Link = {
      ...old,
      from: c.source,
      to: c.target,
      port: port as Link['port'],
      sourceSide: side as Link['sourceSide'],
      targetSide: c.targetHandle === 'in' ? undefined : (c.targetHandle as Link['targetSide']),
    }
    if (!canLink(flow, edge, old))
      return fail(
        t(
          'خروجی آزاد انتخاب کنید یا انتهای اتصال موجود را بکشید.',
          'Use a free output or drag an existing endpoint.',
        ),
      )
    change({ ...flow, edges: old ? flow.edges.map((e) => (e === old ? edge : e)) : [...flow.edges, edge] })
    select(edgeKey(edge))
  }
  function add(
    kind: Step['kind'],
    action?: string,
    point?: Point,
    copy?: Step,
    split?: Link,
    original?: Link,
  ) {
    if (locked) return
    if (flow.nodes.length >= 80) return fail(t('ظرفیت بوم ۸۰ گره است.', 'Maximum of 80 nodes.'))
    const spec = meta(kind, action)
    const base = {
      id: 'n' + crypto.randomUUID().slice(0, 8),
      label: spec.title,
      x: bound(point ? toModel(point).x : 0),
      y: bound(point ? toModel(point).y : 0),
    }
    if (!point)
      while (
        flow.nodes.some((n) => Math.abs(n.x - base.x) < 250 && Math.abs(n.y - base.y) < 140) &&
        base.y < 4800
      )
        base.y += 164
    const field = start?.fields.find((f) => f.type === 'number') ?? start?.fields[0]
    let node: Step
    if (copy) node = { ...copy, id: base.id, x: bound(copy.x + 36), y: bound(copy.y + 156) }
    else
      switch (kind) {
        case 'start':
        case 'quote':
          node = {
            ...base,
            kind: 'start',
            fields: [{ fieldId: 'customer', type: 'text', label: t('مشتری', 'Customer'), required: true }],
          }
          break
        case 'approval':
        case 'task':
          node = {
            ...base,
            kind,
            fields: [{ fieldId: 'note', type: 'textarea', label: t('یادداشت', 'Notes') }],
          }
          break
        case 'condition':
          node = {
            ...base,
            kind,
            field: field?.fieldId ?? 'customer',
            operator: field?.type === 'number' ? 'gte' : 'eq',
            value: field?.type === 'number' ? '1' : '',
          }
          break
        case 'decision':
          node = { ...base, kind, thresholdCents: 500000 }
          break
        case 'action':
          if (!spec.spec) return
          node = {
            ...base,
            kind,
            action: spec.spec.id,
            config: Object.fromEntries(spec.spec.fields.map((f) => [f.key, f.initial ?? spec.title])),
          }
          break
        default:
          node = { ...base, kind }
      }
    if (action === 'customForm' || action === 'customApi') {
      const custom = { type: t('سفارشی', 'Custom'), color: '#a58bff' }
      node = { ...node, custom, label: t('گره سفارشی', 'Custom node') }
      if (action === 'customApi' && apis[0])
        node = {
          ...base,
          custom,
          label: t('عملیات سفارشی', 'Custom operation'),
          kind: 'action',
          action: 'api',
          config: {},
          api: apiDefaults(apis[0]),
        }
      stage({ ...flow, nodes: [...flow.nodes, node] })
      inspect({ node })
      show(false)
      place(undefined)
      return
    }
    let next = { ...flow, nodes: [...flow.nodes, node] }
    if (split) {
      next = arrange({
        ...next,
        edges: [
          ...flow.edges.filter((e) => e !== (original ?? split)),
          { ...split, to: node.id, targetSide: undefined },
          { from: node.id, port: 'next', to: split.to, targetSide: split.targetSide },
        ],
      })
      stage(next)
      inspect({ node: next.nodes.find((n) => n.id === node.id)! })
      return
    }
    change(next)
    select(node.id)
    show(false)
    place(undefined)
    if (!point) fit()
  }
  const palette = [
    ...(['start', 'task', 'condition', 'approval', 'project', 'reject', 'end'] as const).map((kind) => ({
      kind,
      action: undefined,
    })),
    ...registry.map((a) => ({ kind: 'action' as const, action: a.id })),
  ]
  const layout = () => {
    change(arrange(flow))
    fit()
  }
  function customMenu(item?: Target) {
    const target: ContextTarget = item?.node
      ? { kind: 'node', node: item.node }
      : item?.edge
        ? { kind: 'edge', edge: item.edge }
        : { kind: 'canvas' }
    return menuActions
      .filter((a) => !a.visible || a.visible(target))
      .map(({ id, label, icon: Icon, run }) => (
        <button
          key={id}
          onClick={() => {
            try {
              const next = run(structuredClone(target), structuredClone(flow))
              if (next) change(validateDraft(next, t('ویرایش نامعتبر', 'Invalid edit')))
            } catch (e) {
              fail(error(e))
            }
          }}
        >
          {Icon && <Icon size={16} />}
          {label[lang]}
        </button>
      ))
  }
  function commands(item: Target) {
    const { node, edge } = item
    return (
      <>
        <button onClick={() => inspect(item)}>
          <Pencil />
          {t('ویرایش', 'Edit')}
        </button>
        {node && (
          <button onClick={() => add(node.kind, undefined, undefined, node)}>
            <Copy />
            {t('تکثیر', 'Duplicate')}
          </button>
        )}
        {edge && (
          <>
            <button onClick={() => inspect(item)}>
              <Repeat2 />
              {t('تغییر دو سر اتصال', 'Change endpoints')}
            </button>
            <button onClick={() => add('task', undefined, undefined, undefined, edge)}>
              <Plus />
              {t('درج فرم در مسیر', 'Insert form step')}
            </button>
          </>
        )}
        <button className="danger" onClick={() => remove(item)}>
          <Trash2 />
          {t('حذف', 'Delete')}
        </button>
      </>
    )
  }
  useEffect(() => {
    if (!menu) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open(undefined)
    }
    window.addEventListener('keydown', escape)
    const dismiss = (e: Event) => {
      if (!(e.target as Element)?.closest?.('.fm-context')) open(undefined)
    }
    document.addEventListener('pointerdown', dismiss, true)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      window.removeEventListener('keydown', escape)
    }
  }, [menu])
  return (
    <section
      className={'fm-graph' + (portrait ? ' portrait' : '')}
      ref={ref}
      tabIndex={0}
      onKeyDown={(e) => {
        if (edit || locked || (e.target as Element).closest('input,button,textarea,select')) return
        const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id')
        const item = id ? find(id) : target
        if (e.key === 'Escape') {
          select('')
          open(undefined)
          show(false)
        }
        if (e.key === 'Enter' && item) inspect(item)
        if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length > 1) {
          e.preventDefault()
          removeSelection()
          return
        }
        if ((e.key === 'Backspace' || e.key === 'Delete') && item) {
          e.preventDefault()
          remove(item)
        }
        if (e.key === 'F10' && e.shiftKey) {
          e.preventDefault()
          const box = (e.target as Element).getBoundingClientRect()
          open({ x: box.x + 40, y: box.y + 30, target: item })
        }
      }}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDrop={(e) => {
        e.preventDefault()
        const data = e.dataTransfer.getData('application/flowminate')
        const kind = palette.find((p) => (p.action ?? p.kind) === data)
        if (kind) add(kind.kind, kind.action, screenToFlowPosition({ x: e.clientX - 110, y: e.clientY - 55 }))
      }}
    >
      <div className="fm-flow" dir="ltr">
        <ReactFlow<CanvasNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={types}
          fitView
          fitViewOptions={fitParams}
          minZoom={0.1}
          maxZoom={2.4}
          onNodesChange={onNodesChange}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          nodesDraggable={!pan && !locked}
          nodesConnectable={!locked}
          elementsSelectable={!locked}
          panOnDrag={pan || locked ? true : [1]}
          selectionOnDrag={!pan && !locked}
          multiSelectionKeyCode={['Control', 'Meta']}
          onSelectionStart={(event) => {
            marquee.current = { x: event.clientX, y: event.clientY }
          }}
          onSelectionEnd={selectArea}
          onSelectionDragStop={(_, nodes) => moveGroup(nodes)}
          onPaneClick={() => {
            open(undefined)
            select('')
          }}
          onNodeClick={(event, n) => pick(event, n.id)}
          onEdgeClick={(event, e) => pickEdge(event, e.id)}
          onNodeDoubleClick={(_, n) => {
            if (!locked) inspect(find(n.id))
          }}
          onEdgeDoubleClick={(_, e) => {
            if (!locked) inspect(find(e.id))
          }}
          onNodeContextMenu={(e, n) => context(e, find(n.id))}
          onPaneContextMenu={(e) => context(e)}
          onEdgeContextMenu={(ev, e) => context(ev, find(e.id))}
          onNodeDragStop={(_, n, group) => moveGroup(group.length ? group : [n])}
          onConnect={(c) => connect(c)}
          connectionRadius={28}
          edgesReconnectable={!locked}
          reconnectRadius={13}
          onReconnect={(edge, c) => connect(c, find(edge.id)?.edge)}
          onEdgeMouseEnter={(_, e) => hover(e.id)}
          onEdgeMouseLeave={() => hover('')}
        >
          <Background gap={22} size={1.2} color="var(--dot)" />
          {map && (
            <MiniMap
              position={rtl ? 'bottom-right' : 'bottom-left'}
              pannable
              zoomable
              nodeBorderRadius={8}
              nodeColor={(n) => {
                const s = (n as CanvasNode).data.step
                return meta(s.kind, s.kind === 'action' ? s.action : undefined).color
              }}
              maskColor="var(--mask)"
              bgColor="var(--panel)"
            />
          )}
        </ReactFlow>
      </div>
      {!locked && library && (
        <aside className="fm-float fm-library">
          <div className="fm-heading">
            <strong>{t('کتابخانه گره‌ها', 'Node library')}</strong>
            <IconButton title={t('بستن', 'Close')} onClick={() => show(false)}>
              <X />
            </IconButton>
          </div>
          <label className="fm-search">
            <Search />
            <input
              placeholder={t('جستجوی گره…', 'Search nodes…')}
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <button onClick={() => add('task', 'customForm', pending)}>
            <Plus />
            {t('گره سفارشی با فرم', 'Custom form node')}
          </button>
          {apis.length > 0 && (
            <button onClick={() => add('task', 'customApi', pending)}>
              <Plus />
              {t('گره سفارشی API', 'Custom API node')}
            </button>
          )}
          {palette.map(({ kind, action }) => {
            const { Icon, color, title } = meta(kind, action)
            if (!(title + ' ' + (action ?? kind)).toLowerCase().includes(search.toLowerCase())) return null
            return (
              <button
                key={action ?? kind}
                draggable
                style={tone(color)}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/flowminate', action ?? kind)
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                onClick={() => add(kind, action, pending)}
              >
                <span className="fm-glyph">
                  <Icon size={18} />
                </span>
                {title}
                <GripVertical />
              </button>
            )
          })}
        </aside>
      )}
      {menu && !locked && (
        <div
          className="fm-menu fm-context"
          style={{
            left: Math.max(6, Math.min(menu.x, window.innerWidth - 226)),
            top: Math.max(6, Math.min(menu.y, window.innerHeight - 236)),
          }}
          onClick={() => open(undefined)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {menu.target ? (
            commands(menu.target)
          ) : (
            <>
              <button
                onClick={() => {
                  place(screenToFlowPosition(menu))
                  show(true)
                }}
              >
                <Plus />
                {t('افزودن گره', 'Add node')}
              </button>
              <button onClick={rename}>
                <Pencil />
                {t('تغییر نام فرایند', 'Rename workflow')}
              </button>
              <button onClick={layout}>
                <Workflow />
                {t('چیدمان خودکار', 'Auto layout')}
              </button>
              <button onClick={fit}>
                <Scan />
                {t('نمایش همه', 'Fit view')}
              </button>
            </>
          )}
          {customMenu(menu.target)}
        </div>
      )}
      {!locked && !menu && !edit && target && (
        <div className="fm-selection">
          {target.edge && (
            <select
              className="fm-path-picker"
              aria-label={t('انتخاب اتصال', 'Choose connection')}
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              {flow.edges
                .filter(
                  (link) =>
                    !candidates.length ||
                    !candidates.includes(selected) ||
                    candidates.includes(edgeKey(link)),
                )
                .map((link) => (
                  <option key={edgeKey(link)} value={edgeKey(link)}>
                    {find(link.from)?.node?.label} · {port[link.port]} → {find(link.to)?.node?.label} (
                    {link.from} / {link.to})
                  </option>
                ))}
            </select>
          )}
          {commands(target)}
        </div>
      )}
      {!locked && !menu && !edit && selection.length > 1 && (
        <div className="fm-selection">
          <strong>
            {selection.length} {t('انتخاب', 'selected')}
          </strong>
          {flow.edges.some((e) => selection.includes(edgeKey(e))) && (
            <button
              onClick={() =>
                change({
                  ...flow,
                  edges: flow.edges.map((e) =>
                    selection.includes(edgeKey(e)) ? { ...e, animated: !e.animated } : e,
                  ),
                })
              }
            >
              {t('تغییر انیمیشن', 'Toggle animation')}
            </button>
          )}
          <button className="danger" onClick={removeSelection}>
            <Trash2 />
            {t('حذف انتخاب‌ها', 'Delete selection')}
          </button>
          <IconButton title={t('لغو انتخاب', 'Deselect')} onClick={() => select('')}>
            <X />
          </IconButton>
        </div>
      )}
      <div className="fm-dock" dir="ltr">
        {!locked && (
          <>
            <IconButton
              title={t('افزودن گره', 'Add node')}
              className="primary"
              onClick={() => {
                place(undefined)
                show(!library)
              }}
            >
              <Plus />
            </IconButton>
            <IconButton title={t('انتخاب', 'Select')} aria-pressed={!pan} onClick={() => hand(false)}>
              <MousePointer2 />
            </IconButton>
            <IconButton title={t('جابجایی بوم', 'Pan')} aria-pressed={pan} onClick={() => hand(true)}>
              <Hand />
            </IconButton>
            <i />
          </>
        )}
        <IconButton title={t('کوچک‌نمایی', 'Zoom out')} onClick={() => void zoomOut()}>
          <Minus />
        </IconButton>
        <Zoom onClick={fit} />
        <IconButton title={t('بزرگ‌نمایی', 'Zoom in')} onClick={() => void zoomIn()}>
          <Plus />
        </IconButton>
        <IconButton title={t('نمایش همه', 'Fit view')} onClick={fit}>
          <Scan />
        </IconButton>
        <i />
        <IconButton
          className="fm-map"
          title={t('نقشه', 'Minimap')}
          aria-pressed={map}
          onClick={() => showMap(!map)}
        >
          <MapIcon />
        </IconButton>
        {!locked && (
          <IconButton title={t('چیدمان خودکار', 'Auto layout')} onClick={layout}>
            <Workflow />
          </IconButton>
        )}
      </div>
      {!flow.nodes.length && !locked && (
        <button className="fm-empty-add fm-btn" onClick={() => show(true)}>
          <SquareDashedMousePointer />
          {t('گره شروع را اضافه کنید', 'Add a start node')}
        </button>
      )}
      {edit && !locked && (
        <Properties
          key={edit.node?.id ?? 'edge'}
          inserted={!!pendingFlow && !edit.node?.custom}
          flow={pendingFlow ?? flow}
          target={edit}
          save={(next) => {
            change(next)
            if (pendingFlow) fit()
          }}
          close={closeEditor}
          remove={() => (pendingFlow ? closeEditor() : remove(edit))}
          insert={(edge) => add('task', undefined, undefined, undefined, edge, edit.edge)}
        />
      )}
    </section>
  )
}
function Zoom({ onClick }: { onClick: () => void }) {
  const { zoom } = useViewport()
  return (
    <button onClick={onClick} className="fm-pct">
      {Math.round(zoom * 100)}%
    </button>
  )
}
export default function Graph(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  )
}
