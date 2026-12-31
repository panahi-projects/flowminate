export const sample = {
  format: 'flowminate',
  version: 1,
  name: 'تأیید پیش‌فاکتور',
  nodes: [
    {
      id: 'intake',
      kind: 'quote',
      label: 'ثبت پیش‌فاکتور',
      x: 179,
      y: 24,
      fields: [
        {
          fieldId: 'customer',
          type: 'text',
          label: 'نام مشتری',
          required: true,
          placeholder: 'مثلاً شرکت سپهر',
        },
        { fieldId: 'amount', type: 'number', label: 'مبلغ (دلار)', required: true, placeholder: '۵٬۰۰۰' },
        { fieldId: 'description', type: 'textarea', label: 'شرح خدمات', placeholder: 'توضیحات اختیاری' },
      ],
    },
    { id: 'limit', kind: 'decision', label: 'بررسی مبلغ', x: 179, y: 178, thresholdCents: 500000 },
    {
      id: 'manager',
      kind: 'approval',
      label: 'تأیید مدیر',
      x: 338,
      y: 342,
      fields: [{ fieldId: 'note', type: 'textarea', label: 'یادداشت مدیر', placeholder: 'توضیح تصمیم' }],
    },
    { id: 'create', kind: 'project', label: 'ایجاد پروژه', x: 20, y: 518 },
    { id: 'decline', kind: 'reject', label: 'رد پیش‌فاکتور', x: 338, y: 518 },
  ],
  edges: [
    { from: 'intake', port: 'next', to: 'limit' },
    { from: 'limit', port: 'otherwise', to: 'create' },
    { from: 'limit', port: 'above', to: 'manager' },
    { from: 'manager', port: 'approve', to: 'create' },
    { from: 'manager', port: 'reject', to: 'decline' },
  ],
}
