import { isFinanciallyEffectiveTransaction, moneyToCents } from './finance.js'

export function canLinkAccount(transaction = {}) {
  return (
    isFinanciallyEffectiveTransaction(transaction) &&
    !transaction.cardId &&
    !transaction.invoicePayment &&
    transaction.kind !== 'invoice_payment' &&
    transaction.flowType !== 'invoice_payment' &&
    !transaction.isCreditPurchase &&
    transaction.paymentMethod !== 'credit_card' &&
    (transaction.type === 'income' || transaction.type === 'expense')
  )
}

// Explicit status takes precedence over the legacy boolean. Missing evidence is unknown.
export function accountSettlementState(transaction = {}) {
  const { paymentStatus, isPaid } = transaction
  if (paymentStatus === 'cancelled') return 'cancelled'
  if (paymentStatus === 'partial') return 'partial'
  if (paymentStatus === 'pending' || paymentStatus === 'overdue') return 'pending'
  if (paymentStatus === 'paid') return isPaid === false ? 'unknown' : 'confirmed'
  if (paymentStatus != null) return 'unknown'
  if (isPaid === true) return 'confirmed'
  if (isPaid === false) return 'pending'
  return 'unknown'
}

export function linkedMovementCents(transaction = {}) {
  if (!canLinkAccount(transaction) || accountSettlementState(transaction) !== 'confirmed') return 0
  const cents = moneyToCents(transaction.amount)
  if (cents < 0) return 0
  if (transaction.isSavings) {
    if (transaction.savingsMovement === 'withdrawal') return cents
    if (!transaction.savingsMovement || transaction.savingsMovement === 'deposit') return -cents
    return 0
  }
  return transaction.type === 'income' ? cents : -cents
}

export function registeredAccountSummary(account, transactions = []) {
  if (!account?.id || !Number.isSafeInteger(account.initialBalanceCents)) return null
  let balance = account.initialBalanceCents
  let unknownCount = 0
  let pendingCount = 0
  let partialCount = 0
  for (const transaction of transactions) {
    if (transaction.accountId !== account.id || !canLinkAccount(transaction)) continue
    const state = accountSettlementState(transaction)
    if (state === 'unknown') unknownCount += 1
    if (state === 'pending') pendingCount += 1
    if (state === 'partial') partialCount += 1
    balance += linkedMovementCents(transaction)
    if (!Number.isSafeInteger(balance)) return null
  }
  return { balance, unknownCount, pendingCount, partialCount }
}

export function registeredAccountBalance(account, transactions = []) {
  return registeredAccountSummary(account, transactions)?.balance ?? null
}
