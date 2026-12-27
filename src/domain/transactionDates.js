const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function validIsoDate(value) {
  return typeof value === 'string' && ISO_DATE.test(value)
}

export function formatTransactionIsoDate(value) {
  if (!validIsoDate(value)) return 'data indisponível'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

export function isStructuredCreditPurchase(transaction = {}) {
  return Boolean(
    transaction.type === 'expense' &&
    transaction.paymentMethod === 'credit_card' &&
    transaction.isCreditPurchase,
  )
}

export function getTransactionPurchaseDate(transaction = {}) {
  const candidate = transaction.purchaseDate || transaction.originalPurchaseDate || transaction.date

  return validIsoDate(candidate) ? candidate : ''
}

export function getTransactionAccountingDate(transaction = {}) {
  const candidate = transaction.dueDate || transaction.date
  return validIsoDate(candidate) ? candidate : ''
}

export function getTransactionActivityDate(transaction = {}) {
  if (isStructuredCreditPurchase(transaction)) return getTransactionPurchaseDate(transaction)
  return validIsoDate(transaction.date)
    ? transaction.date
    : getTransactionAccountingDate(transaction)
}

// Competência financeira: parcelas entram no mês do vencimento informado.
// A data da compra permanece disponível para o detalhe e a auditoria.
export function getTransactionLedgerDate(transaction = {}) {
  if (
    transaction.type === 'expense' &&
    (isStructuredCreditPurchase(transaction) || transaction.isInstallment)
  ) {
    return (
      getTransactionAccountingDate(transaction) ||
      (validIsoDate(transaction.date) ? transaction.date : '') ||
      getTransactionActivityDate(transaction)
    )
  }

  return getTransactionActivityDate(transaction)
}

// Diz onde a compra foi parar quando ela conta em outra data que não a da compra.
export function describeSavedPurchase(transaction = {}) {
  const due = getTransactionAccountingDate(transaction)
  if (!isStructuredCreditPurchase(transaction) || !due) return ''
  const [year, month] = due.split('-').map(Number)
  const label = new Date(year, month - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
  return `Está em ${label}, com pagamento em ${formatTransactionIsoDate(due)}.`
}

export function getTransactionDateContext(transaction = {}) {
  const purchaseDate = getTransactionPurchaseDate(transaction)
  const transactionDate = validIsoDate(transaction.date) ? transaction.date : ''
  const accountingDate = getTransactionAccountingDate(transaction)
  const structuredCredit = isStructuredCreditPurchase(transaction)
  const hasSeparateAccountingDate = Boolean(
    structuredCredit && purchaseDate && accountingDate && purchaseDate !== accountingDate,
  )

  return {
    structuredCredit,
    purchaseDate,
    transactionDate,
    accountingDate,
    activityDate: getTransactionActivityDate(transaction),
    purchaseLabel: formatTransactionIsoDate(purchaseDate),
    transactionLabel: formatTransactionIsoDate(transactionDate),
    accountingLabel: formatTransactionIsoDate(accountingDate),
    hasSeparateAccountingDate,
  }
}

export function isProtectedTransactionGroup(transaction = {}) {
  return Boolean(
    (transaction.isInstallment && transaction.installmentGroupId) ||
    (transaction.isRecurring && transaction.recurringGroupId),
  )
}
