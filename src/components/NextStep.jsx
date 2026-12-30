import React, { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { buildPriorities } from '../domain/priorities'
import { analyzeSpendingLeaks } from '../domain/spendingLeaks'

// O que pede atenção primeiro, em uma linha; os outros, no máximo dois, abrem com um toque.
export default function NextStep({ transactions, loading, ...signals }) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const spendingLeakReport = useMemo(() => analyzeSpendingLeaks(transactions), [transactions])
  const { priorities } = buildPriorities({ ...signals, spendingLeakReport })
  // Sem os dados completos, ou sem nenhum lançamento, qualquer conselho seria falso.
  if (loading || !transactions.length || !priorities.length) return null
  const [first, ...others] = priorities

  return (
    <section
      aria-label="Próximo passo"
      className="mt-6 border-t border-white/15 pt-2 text-sm text-[--hero-text]"
    >
      <Step step={first}>
        {others.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={listId}
            className="min-h-11 px-1 text-xs font-semibold text-[--hero-text] hover:text-white hover:underline"
          >
            {open ? 'Mostrar só o primeiro' : `Ver mais ${others.length}`}
          </button>
        )}
      </Step>
      <div id={listId} hidden={!open}>
        {others.map((step) => (
          <Step key={step.id} step={step} />
        ))}
      </div>
    </section>
  )
}

function Step({ step, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4">
      <p className="min-w-0 flex-1 basis-56 py-1.5 leading-snug">
        <strong className="font-bold text-white">{step.title}.</strong> {step.detail}
      </p>
      <Link
        to={step.to}
        className="inline-flex min-h-11 items-center max-sm:-ml-1 px-1 font-bold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
      >
        {step.actionLabel}
      </Link>
      {children}
    </div>
  )
}
