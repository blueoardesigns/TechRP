import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import * as Sentry from '@sentry/nextjs'
import './globals.css'
import { AuthProvider } from '@/components/auth-provider'
import { ToastProvider } from '@/components/ui/toast'
import { ConfirmProvider } from '@/components/ui/dialog'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })

export function generateMetadata(): Metadata {
  return {
    title: 'TechRP — Voice AI Training',
    description: 'Voice AI roleplay training for restoration technicians',
    other: {
      ...Sentry.getTraceData()
    }
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="antialiased">
        <AuthProvider>
          <ToastProvider>
            <ConfirmProvider>{children}</ConfirmProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
