import React from 'react'
import { clsx } from 'clsx'
import { Paperclip, Wallet } from 'lucide-react'
import { formatCurrency } from '../utils'
import { dateGroupMeta } from '../domain/dateGroups'
import { getTransactionDateContext, getTransactionLedgerDate } from '../domain/transactionDates'
import { categoryAccentStyle } from '../domain/categoryComposition'
import { getSavingsDestinationLabel } from '../domain/savings'
import { SavingsIcon } from './icons'
import CategoryIcon from './CategoryIcon'

const shortDate = (iso) => {
  if (!iso) return 'Sem data'
  const { day, month } = dateGroupMeta(iso)
  return `${day} ${month}`
}

export default function RecentTransaction({ tx, categories, className }) {
  const cat = categories.find((c) => c.id === tx.categoryId)
  const isIncome = tx.type === 'income' && !tx.isSavings
  const dateContext = getTransactionDateContext(tx)
  return (
    <div
      className={clsx(
        'flex items-center gap-3 py-3 border-b border-[--border-subtle] last:border-0',
        className,
      )}
    >
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 ${cat && !tx.isSavings ? 'category-colored-avatar' : 'bg-[--brand-50]'}`}
        style={cat && !tx.isSavings ? categoryAccentStyle(cat) : undefined}
      >
        {tx.isSavings ? (
          <SavingsIcon size={22} aria-hidden="true" />
        ) : cat ? (
          <CategoryIcon category={cat} size={22} />
        ) : isIncome ? (
          <Wallet size={18} aria-hidden="true" />
        ) : (
          <CategoryIcon name="Sem categoria" size={22} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="min-w-0 truncate text-sm font-semibold text-[--text-primary]">
            {tx.description || (tx.isSavings ? 'Poupança' : cat?.name) || 'Sem descrição'}
          </p>
          {tx.attachments?.length > 0 && (
            <span
              title={`${tx.attachments.length} comprovante(s) anexado(s)`}
              aria-label={`${tx.attachments.length} comprovante(s) anexado(s)`}
              className="shrink-0 text-[--text-brand]"
            >
              <Paperclip size={13} aria-hidden="true" />
            </span>
          )}
        </div>
        <p className="text-xs text-[--text-tertiary]">
          {shortDate(getTransactionLedgerDate(tx))}
          {dateContext.hasSeparateAccountingDate ? ` · compra ${dateContext.purchaseLabel}` : ''}
          {cat && !tx.isSavings ? ` · ${cat.name}` : ''}
          {tx.isSavings ? ` · ${getSavingsDestinationLabel(tx)}` : ''}
        </p>
      </div>
      <span
        className={`max-w-[46%] flex-shrink-0 break-words text-right text-xs font-bold tabular-nums [overflow-wrap:anywhere] sm:text-sm ${
          tx.isSavings
            ? tx.savingsMovement === 'withdrawal'
              ? 'text-[--danger-text]'
              : 'text-[--text-brand]'
            : isIncome
              ? 'text-[--success-text]'
              : 'text-[--danger-text]'
        }`}
      >
        {tx.isSavings ? (tx.savingsMovement === 'withdrawal' ? '−' : '+') : isIncome ? '+' : '−'}
        {formatCurrency(tx.amount)}
      </span>
    </div>
  )
}
