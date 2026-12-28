import React, { useId, useState } from 'react'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'
import { Card } from './ui'

const storageKey = (id) => `meu-real-resumo-${id}`

function startsOpen(id, startClosed, startOpen) {
  if (startOpen) return true
  try {
    const saved = localStorage.getItem(storageKey(id))
    if (saved) return saved === 'aberto'
  } catch {
    // Sem armazenamento local, vale o padrão da tela.
  }
  if (startClosed) return false
  return window.matchMedia?.('(min-width: 1024px)')?.matches ?? true
}

// Uma linha responde à pergunta do bloco; o detalhe abre com um toque. No computador já começa aberto.
export default function SummarySection({
  id,
  icon: Icon,
  title,
  summary,
  tone,
  help,
  notice,
  startClosed = false,
  startOpen = false,
  action,
  className,
  children,
}) {
  const contentId = useId()
  const [open, setOpen] = useState(() => startsOpen(id, startClosed, startOpen))

  const toggle = () => {
    try {
      localStorage.setItem(storageKey(id), open ? 'fechado' : 'aberto')
    } catch {
      // A escolha vale só até sair da tela.
    }
    setOpen(!open)
  }

  return (
    <Card className={clsx('h-full min-w-0', className)}>
      <h2>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={contentId}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl text-left"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[--brand-50] text-[--brand-600]"
          >
            <Icon size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-[--text-tertiary] [overflow-wrap:anywhere]">
              {title}
            </span>{' '}
            <span
              className={clsx(
                'block text-sm font-black tabular-nums [overflow-wrap:anywhere]',
                tone === 'danger' && 'text-[--danger-text]',
                tone === 'warning' && 'text-[--warning-text]',
                !tone && 'text-[--text-primary]',
              )}
            >
              {summary}
            </span>
            {!open && notice && (
              <span className="mt-0.5 block text-xs font-semibold text-[--warning-text]">
                {notice}
              </span>
            )}
          </span>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={clsx(
              'shrink-0 text-[--text-tertiary] transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
      </h2>
      {action && <div className="mt-3">{action}</div>}
      <div id={contentId} hidden={!open} className="mt-4">
        {open && (
          <>
            {help && <p className="mb-3 text-xs text-[--text-tertiary]">{help}</p>}
            {children}
          </>
        )}
      </div>
    </Card>
  )
}
