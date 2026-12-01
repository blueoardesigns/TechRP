'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Button } from './button'

interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

type ConfirmFn = (opts: ConfirmOptions | string) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn>(async () => false)

/** Replaces window.confirm(): `if (!(await confirm({ title: 'Delete persona?', danger: true }))) return` */
export function useConfirm() {
  return useContext(ConfirmContext)
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<(v: boolean) => void>()
  const confirmBtn = useRef<HTMLButtonElement>(null)

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(typeof o === 'string' ? { title: o } : o)
    return new Promise<boolean>((resolve) => { resolver.current = resolve })
  }, [])

  const close = useCallback((value: boolean) => {
    resolver.current?.(value)
    setOpts(null)
  }, [])

  useEffect(() => {
    if (!opts) return
    confirmBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [opts, close])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {opts && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 animate-fade-in" onClick={() => close(false)}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl animate-toast-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="confirm-title" className="text-lg font-semibold text-white">{opts.title}</h2>
            {opts.description && <p className="mt-2 text-sm leading-6 text-muted">{opts.description}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => close(false)}>{opts.cancelLabel ?? 'Cancel'}</Button>
              <Button ref={confirmBtn} variant={opts.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
                {opts.confirmLabel ?? 'Confirm'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
