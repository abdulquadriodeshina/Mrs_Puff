import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'AutoGrade AI',
  description: 'AutoGrade AI by Cowry Consulting — automated assessment scoring and feedback',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="font-body antialiased">{children}</body>
    </html>
  )
}
