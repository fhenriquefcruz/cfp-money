import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatCurrency } from '../utils'
import { categoryAccentStyle } from '../domain/categoryComposition'
import CategoryIcon from './CategoryIcon'
import SummarySection from './SummarySection'
import { ProgressBar } from './ui'

export default function BudgetAlertsSection({ alerts }) {
  const [first] = alerts
  const name = first.cat?.name || 'Categoria'

  return (
    <SummarySection
      className="lg:order-2"
      id="limites"
      icon={AlertTriangle}
      title="Orçamento"
      tone={first.pct > 100 ? 'danger' : 'warning'}
      summary={
        first.pct > 100
          ? `${name} passou ${formatCurrency(first.spent - first.budget.amount)} do limite`
          : `${name} usou ${Math.floor(first.pct)}% do limite`
      }
    >
      <div className="space-y-3">
        {alerts.map(({ budget, cat, spent }) => (
          <div key={budget.id} className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
              style={cat ? categoryAccentStyle(cat) : undefined}
            >
              <CategoryIcon category={cat} size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-[--text-primary] truncate">{cat?.name}</span>
                <span
                  className={
                    spent > budget.amount
                      ? 'text-[--danger-text] font-bold'
                      : 'text-[--text-secondary]'
                  }
                >
                  {formatCurrency(spent, { compact: true })} /{' '}
                  {formatCurrency(budget.amount, { compact: true })}
                </span>
              </div>
              <ProgressBar value={spent} max={budget.amount} animated />
            </div>
          </div>
        ))}
      </div>
      <Link
        to="/budgets"
        className="block mt-3 text-xs text-[--text-brand] hover:underline text-center"
      >
        Gerenciar orçamentos
      </Link>
    </SummarySection>
  )
}
