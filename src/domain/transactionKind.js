import { ArrowLeftRight, PiggyBank, TrendingDown, TrendingUp } from 'lucide-react'

export const TRANSACTION_KIND = {
  income: ['Receita', TrendingUp],
  expense: ['Despesa', TrendingDown],
  transfer: ['Transferência', ArrowLeftRight],
  savings: ['Aporte / reserva', PiggyBank],
}

export const getKind = (transaction) =>
  transaction.isSavings
    ? 'savings'
    : transaction.flowType === 'transfer' || transaction.kind === 'transfer'
      ? 'transfer'
      : transaction.type === 'income'
        ? 'income'
        : 'expense'
