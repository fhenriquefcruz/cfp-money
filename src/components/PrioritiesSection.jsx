import React, { useMemo } from 'react'
import { ListChecks } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buildPriorities } from '../domain/priorities'
import { analyzeSpendingLeaks } from '../domain/spendingLeaks'
import SummarySection from './SummarySection'

const TONE = { critical: 'danger', warning: 'warning' }

// O que pede atenção primeiro, no máximo três itens. Só faz sentido no mês atual.
export default function PrioritiesSection({ transactions, ...signals }) {
  const spendingLeakReport = useMemo(() => analyzeSpendingLeaks(transactions), [transactions])
  const { priorities } = buildPriorities({ ...signals, spendingLeakReport })
  if (!priorities.length) return null
  const [first, ...others] = priorities

  return (
    <SummarySection
      id="prioridades"
      icon={ListChecks}
      title="Suas prioridades agora"
      summary={others.length ? `${first.title} e mais ${others.length}` : first.title}
      tone={TONE[first.level]}
    >
      <ul className="divide-y divide-[--border-subtle]">
        {priorities.map((priority) => (
          <li key={priority.id} className="py-3 first:pt-0 last:pb-0">
            <p className="text-sm font-bold text-[--text-primary]">{priority.title}</p>
            <p className="mt-0.5 text-xs text-[--text-secondary]">{priority.detail}</p>
            <Link
              to={priority.to}
              className="inline-flex min-h-11 items-center text-xs font-bold text-[--text-brand] hover:underline"
            >
              {priority.actionLabel}
            </Link>
          </li>
        ))}
      </ul>
    </SummarySection>
  )
}
