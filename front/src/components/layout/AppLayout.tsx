import type { ReactNode } from 'react'
import { Footer } from './Footer'

type AppLayoutProps = { navigation: ReactNode; message: string; restoring: boolean; children: ReactNode }

export function AppLayout({ navigation, message, restoring, children }: AppLayoutProps) {
  // The column layout keeps the footer at the bottom on short pages.
  return <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
    {navigation}
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:py-14">
      {message && <p className="mb-4 text-sm text-slate-700" role="status">{message}</p>}
      {restoring ? <p role="status">Recuperando sesión...</p> : children}
    </main>
    <Footer />
  </div>
}
