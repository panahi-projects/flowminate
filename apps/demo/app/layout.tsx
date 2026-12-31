import type { ReactNode } from 'react'
import '@fontsource-variable/vazirmatn'
import '@xyflow/react/dist/style.css'
import 'react-forminate/styles.css'
import 'react-forminate-builder/styles.css'
import '@flowminate/react/styles.css'

export const metadata = { title: 'Flowminate | طراحی گردش‌کار' }
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  )
}
