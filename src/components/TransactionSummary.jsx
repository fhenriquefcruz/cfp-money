import React from 'react'
import { PieChart } from 'lucide-react'
import { formatCurrency } from '../utils'
import CategoryCompositionVisual from './CategoryCompositionVisual'
import SummarySection from './SummarySection'

export function TransactionSummary({ summary }) {
  const items = [
    ['Receitas', summary.income, 'text-[--success-text]'],
    ['Despesas', summary.expenses, 'text-[--danger-text]'],
    [
      'Resultado',
      summary.balance,
      summary.balance >= 0 ? 'text-[--text-primary]' : 'text-[--danger-text]',
    ],
    ['Guardado', summary.savings, 'text-[--text-brand]'],
  ]
  return (
    <dl className="aurora-card grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl px-4 py-3 sm:grid-cols-4">
      {items.map(([label, value, color]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-[--text-tertiary]">{label}</dt>
          <dd className={`text-sm font-black tabular-nums [overflow-wrap:anywhere] ${color}`}>
            {formatCurrency(value)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function SpendingByCategory({ items, selectedCategoryId, onSelect }) {
  const [leader] = items
  return (
    <section aria-label="Composição dos gastos filtrados">
      <SummarySection
        id="transacoes-gastos"
        icon={PieChart}
        title="Onde estão os gastos"
        summary={
          selectedCategoryId === 'all'
            ? `${leader.categoryName}, ${Math.round(leader.sharePercent)}% dos gastos`
            : `Mostrando só ${leader.categoryName}`
        }
        help="Toque em uma categoria para ver só os lançamentos dela."
      >
        {selectedCategoryId !== 'all' && (
          <button
            type="button"
            onClick={() => onSelect('all')}
            className="mb-3 min-h-11 rounded-xl border border-[--border-default] px-3 text-xs font-bold text-[--text-secondary] hover:bg-[--bg-hover]"
          >
            Todas as categorias
          </button>
        )}
        <CategoryCompositionVisual
          items={items}
          selectedCategoryId={selectedCategoryId}
          onSelect={onSelect}
        />
      </SummarySection>
    </section>
  )
}
