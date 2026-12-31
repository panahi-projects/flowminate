const entry = (id, label, x, y, fields) => ({ id, label, kind: 'start', x, y, fields, columns: 12 })
const edge = (from, to, port = 'next', extra = {}) => ({ from, to, port, ...extra })
const field = (fieldId, label, type = 'text', gridColumn = 12) => ({
  fieldId,
  label,
  type,
  required: true,
  gridColumn,
})
const main = field('customer', 'نام و نام خانوادگی')
const tel = field('phone', 'شمارهٔ تماس', 'tel', 6)
const note = { fieldId: 'note', type: 'textarea', label: 'یادداشت کارشناس' }
export const workflows = {
  leads: {
    format: 'flowminate',
    version: 1,
    name: 'ارزیابی سرنخ فروش',
    nodes: [
      entry('contact', 'ثبت سرنخ جدید', 0, 180, [main, tel, field('score', 'امتیاز سرنخ', 'number', 6)]),
      {
        id: 'score',
        kind: 'condition',
        label: 'بررسی امتیاز',
        field: 'score',
        operator: 'gte',
        value: '70',
        x: 332,
        y: 184,
      },
      { id: 'assign', kind: 'approval', label: 'بررسی مدیر فروش', x: 668, y: 36, fields: [note] },
      {
        id: 'remind',
        kind: 'action',
        label: 'پیگیری در تلگرام',
        action: 'telegram',
        config: { message: 'تماس با {{customer}} برای تکمیل اطلاعات' },
        x: 668,
        y: 361,
      },
      { id: 'project', kind: 'project', label: 'ایجاد پروژه', x: 1004, y: 0 },
      { id: 'lost', kind: 'reject', label: 'رد سرنخ', x: 1004, y: 185 },
      { id: 'wait', kind: 'end', label: 'ثبت پیگیری', x: 1004, y: 367 },
    ],
    edges: [
      edge('contact', 'score', 'next', { animated: true }),
      edge('score', 'assign', 'yes'),
      edge('score', 'remind', 'no'),
      edge('assign', 'project', 'approve', { animated: true }),
      edge('assign', 'lost', 'reject'),
      edge('remind', 'wait', 'next', { style: 'default' }),
    ],
  },
  onboarding: {
    format: 'flowminate',
    version: 1,
    name: 'استقبال از مشتری',
    nodes: [
      entry('account', 'ثبت مشتری', 0, 40, [main, tel, field('email', 'ایمیل', 'email', 6)]),
      {
        id: 'welcome',
        kind: 'action',
        action: 'bale',
        config: { message: '{{customer}} عزیز، خوش آمدید!' },
        label: 'پیام خوشامد بله',
        x: 315,
        y: 40,
      },
      {
        id: 'call',
        kind: 'task',
        label: 'تماس آشنایی',
        x: 630,
        y: 40,
        fields: [{ ...note, required: true }],
      },
      {
        id: 'notice',
        kind: 'action',
        label: 'اعلان داخلی',
        action: 'notification',
        config: { message: 'معارفهٔ {{customer}} انجام شد.' },
        x: 945,
        y: 40,
      },
      { id: 'finish', kind: 'end', label: 'پایان معارفه', x: 1260, y: 58 },
    ],
    edges: [
      edge('account', 'welcome'),
      edge('welcome', 'call'),
      edge('call', 'notice'),
      edge('notice', 'finish'),
    ],
  },
}
export const demoApis = {
  lookupCustomer: {
    inputs: ['name'],
    outputs: ['customerId'],
    simulated: true,
    execute: async ({ inputs }) => ({ customerId: 'demo-' + inputs.name }),
  },
  crm: {
    paths: ['leads/create', 'contacts/update'],
    inputs: ['customerId'],
    outputs: ['receipt'],
    simulated: true,
    execute: async ({ inputs, path }) => ({ receipt: path + '/' + inputs.customerId }),
  },
}
const simulated = { keys: ['message'], execute: async () => 'simulated' }
export const demoActions = {
  telegram: simulated,
  bale: simulated,
  notification: { keys: ['message'], execute: async () => 'delivered' },
  crmTag: { keys: ['tag'], execute: async () => 'simulated' },
}
