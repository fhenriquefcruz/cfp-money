import React, { useState } from 'react'
import { FileText } from 'lucide-react'
import {
  useCategories,
  useCreditCards,
  useInvoiceEvents,
  useNotifications,
  useTransactions,
} from '../contexts/AppContext'
import { getTransactionLedgerDate } from '../domain/transactionDates'
import { downloadFile } from '../utils'
import { Button } from './ui'

const byNewest = (left, right) =>
  getTransactionLedgerDate(right).localeCompare(getTransactionLedgerDate(left))

// Baixa o mesmo relatório que a API de leitura entrega aos assistentes.
export default function StatementPdfButton({
  transactions,
  range,
  activeFilters = 0,
  newestFirst = false,
  ...props
}) {
  const { transactions: allTransactions } = useTransactions()
  const { categories } = useCategories()
  const { creditCards } = useCreditCards()
  const { invoiceEvents } = useInvoiceEvents()
  const { showNotification } = useNotifications()
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    setExporting(true)
    try {
      const { buildStatementPdf, statementFileName } = await import('../domain/statementPdf')
      const bytes = buildStatementPdf({
        transactions: newestFirst ? [...transactions].sort(byNewest) : transactions,
        allTransactions,
        categories,
        creditCards,
        invoiceEvents,
        range,
        filters: activeFilters > 0 ? 'Só os lançamentos filtrados' : '',
      })
      downloadFile(bytes, statementFileName(range), 'application/pdf')
    } catch (error) {
      console.error(error)
      showNotification('Não foi possível gerar o PDF. Tente de novo.', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <Button
      size="sm"
      icon={<FileText size={14} />}
      onClick={handleExport}
      loading={exporting}
      loadingLabel="Montando o PDF"
      {...props}
    >
      PDF
    </Button>
  )
}
