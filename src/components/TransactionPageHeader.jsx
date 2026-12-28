import React from 'react'
import { Plus } from 'lucide-react'
import { Button } from './ui'

export function TransactionViewSwitcher({ invoiceView, onChange }) {
  return (
    <div
      aria-label="Visualização de transações"
      className="flex gap-2 rounded-2xl border border-[--border-default] bg-[--bg-subtle] p-1"
    >
      {[
        ['transactions', 'Lançamentos'],
        ['cards', 'Faturas'],
      ].map(([view, label]) => (
        <button
          key={view}
          type="button"
          onClick={() => onChange(view)}
          aria-pressed={invoiceView === (view === 'cards')}
          className="min-h-10 flex-1 rounded-xl px-3 text-sm font-bold text-[--text-secondary] transition-colors hover:bg-[--bg-hover] aria-pressed:bg-[--segment-active] aria-pressed:text-[--text-primary] aria-pressed:shadow-sm"
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function TransactionPageHeader({ invoiceView, onNew, children }) {
  return (
    <header className="operational-page__header flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-black text-[--text-primary]">Transações</h1>
        <p className="hidden text-sm text-[--text-tertiary] sm:block">
          {invoiceView
            ? 'A fatura soma só as parcelas do período.'
            : 'Compras no cartão entram no mês em que você paga.'}
        </p>
      </div>
      <div className="hidden flex-wrap items-center gap-1 sm:flex">
        {children}
        <Button
          variant="primary"
          size="sm"
          icon={<Plus size={16} />}
          onClick={onNew}
          className="ml-1 hidden lg:inline-flex"
        >
          Nova transação
        </Button>
      </div>
    </header>
  )
}

export function TransactionMobileAction({ onNew }) {
  return (
    <button
      type="button"
      onClick={onNew}
      className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[--brand-600] text-[--on-primary] glass-action transition-all hover:bg-[--brand-700] active:scale-95 lg:hidden"
      aria-label="Adicionar nova transação"
    >
      <Plus size={24} />
    </button>
  )
}
