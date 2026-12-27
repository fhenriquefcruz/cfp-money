import React from 'react'
import { ArrowLeftRight, PiggyBank, TrendingDown, TrendingUp } from 'lucide-react'
import { formatCurrency } from '../utils'
import CategoryCompositionVisual from './CategoryCompositionVisual'

export function TransactionSummary({ summary }) {
  const items = [
    ['Receitas', summary.income, 'var(--success-text)', TrendingUp],
    ['Despesas', summary.expenses, 'var(--danger-text)', TrendingDown],
    [
      'Resultado',
      summary.balance,
      summary.balance >= 0 ? 'var(--text-brand)' : 'var(--danger-text)',
      ArrowLeftRight,
    ],
    ['Poupado no período', summary.savings, 'var(--text-brand)', PiggyBank],
  ]
  return (
    <div className="operational-summary-grid grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(([label, value, color, Icon]) => (
        <div
          key={label}
          className="aurora-card operational-summary-card flex min-w-0 items-center gap-2 rounded-2xl p-3"
        >
          <div
            className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-xl"
            style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
          >
            <Icon size={13} />
          </div>
          <div className="min-w-0">
            <p className="mb-0.5 text-xs leading-none text-[--text-tertiary]">{label}</p>
            <p
              className="break-words text-xs font-black tabular-nums [overflow-wrap:anywhere] min-[390px]:text-sm"
              style={{ color }}
            >
              {formatCurrency(value)}
            </p>
          </div>
        </div>
      ))}
    </div>
  )
}

export function SpendingByCategory({ items, selectedCategoryId, onSelect }) {
  return (
    <section
      aria-label="Composição dos gastos filtrados"
      className="aurora-card category-composition-panel rounded-3xl p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-[--text-brand]">
            Leitura do período
          </p>
          <h2 className="mt-1 text-base font-black text-[--text-primary]">Onde estão os gastos</h2>
          <p className="mt-1 text-xs text-[--text-tertiary]">
            Atualizado pelos filtros selecionados. Selecione uma categoria para ver seus
            lançamentos.
          </p>
        </div>
        {selectedCategoryId !== 'all' && (
          <button
            type="button"
            onClick={() => onSelect('all')}
            className="min-h-9 rounded-xl border border-[--border-default] px-3 text-xs font-bold text-[--text-secondary] hover:bg-[--bg-hover]"
          >
            Todas as categorias
          </button>
        )}
      </div>
      <CategoryCompositionVisual
        items={items}
        selectedCategoryId={selectedCategoryId}
        onSelect={onSelect}
      />
    </section>
  )
}
