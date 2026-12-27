// src/components/TransactionForm.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FileText,
  Calendar,
  CreditCard,
  ArrowUpCircle,
  ArrowDownCircle,
  RefreshCw,
  Layers,
  PiggyBank,
  ChevronDown,
  Paperclip,
  X,
} from 'lucide-react'
import {
  useCategories,
  useCreditCards,
  useGoals,
  useNotifications,
  useTransactions,
} from '../contexts/AppContext'
import { Modal, Button, Input } from './ui'
import CategoryIcon from './CategoryIcon'
import QuickCreditCardForm from './QuickCreditCardForm'
import CardInstallmentsEditor from './CardInstallmentsEditor'
import { useAuth } from '../contexts/AuthContext'
import {
  ATTACHMENT_ACCEPT,
  uploadTransactionAttachment,
  validateReceiptFile,
} from '../services/transactionAttachments'
import { PAYMENT_METHODS } from '../utils'
import { format, addMonths } from 'date-fns'
import {
  buildCreditTransaction,
  calculateInvoiceSchedule,
  shiftDueDate,
  splitInstallmentAmounts,
} from '../domain/creditCards'
import {
  DIRECT_CARD_MODE,
  buildCardInstallments,
  findInvalidInstallment,
  previewCardInstallments,
} from '../domain/cardInstallments'
import { reviewTransactionCategory } from '../domain/categoryReview'
import { formatTransactionIsoDate } from '../domain/transactionDates'
import { UNCLASSIFIED_SAVINGS_DESTINATION } from '../domain/savings'
import { useAccounts } from '../contexts/AccountsContext'
import { canLinkAccount, accountSettlementState } from '../domain/accountTransactions'
import { createPaymentStatusChange } from '../domain/paymentControl'

// ── Máscara monetária ──
function maskCurrency(raw) {
  const digits = String(raw).replace(/\D/g, '')
  if (!digits) return ''
  const num = parseInt(digits, 10) / 100
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
}
function parseCurrency(masked) {
  if (!masked) return 0
  return parseFloat(String(masked).replace(/\./g, '').replace(',', '.')) || 0
}

function CurrencyInput({ id, label, value, onChange, error, placeholder = '0,00', required }) {
  const generatedId = React.useId()
  const inputId = id || generatedId
  const errorId = `${inputId}-error`

  return (
    <div>
      {label && (
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-[--text-secondary] block mb-1.5"
        >
          {label}
          {required && (
            <span aria-hidden="true" className="ml-0.5 text-[--danger-text]">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[--text-secondary] pointer-events-none">
          R$
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(maskCurrency(e.target.value))}
          onKeyDown={(e) => {
            const allowed = [
              'Backspace',
              'Delete',
              'Tab',
              'ArrowLeft',
              'ArrowRight',
              'ArrowUp',
              'ArrowDown',
            ]
            if (allowed.includes(e.key) || e.ctrlKey || e.metaKey) return
            if (!/^\d$/.test(e.key)) e.preventDefault()
          }}
          className={`w-full bg-[--bg-surface] border rounded-xl pl-10 pr-4 py-3 text-xl font-black
            text-[--text-primary] placeholder:text-[--text-tertiary] focus:outline-none
            focus:ring-2 focus:ring-[--brand-500] transition-all
            ${error ? 'border-[--danger-border]' : 'border-[--border-default]'}`}
        />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-[--danger-text] mt-1">
          {error}
        </p>
      )}
    </div>
  )
}

// Mudar a compra refaz a sugestão das parcelas.
const INSTALLMENT_SOURCE_FIELDS = new Set([
  'txType',
  'amount',
  'dueDate',
  'paymentMethod',
  'isInstallment',
  'installments',
])

const purchaseDateOf = (transaction) =>
  transaction.isCreditPurchase || transaction.cardId
    ? transaction.purchaseDate || transaction.originalPurchaseDate || transaction.date
    : transaction.date

// Tipos de lançamento
const TX_TYPES = [
  { id: 'expense', label: 'Despesa', icon: <ArrowDownCircle size={15} />, color: 'danger' },
  { id: 'income', label: 'Receita', icon: <ArrowUpCircle size={15} />, color: 'success' },
  { id: 'savings', label: 'Poupança', icon: <PiggyBank size={15} />, color: 'brand' },
]

const EMPTY_FORM = {
  txType: 'expense', // 'expense' | 'income' | 'savings'
  amount: '',
  description: '',
  categoryId: '',
  date: format(new Date(), 'yyyy-MM-dd'),
  dueDate: '',
  paymentMethod: 'pix',
  notes: '',
  savingsMovement: 'deposit',
  savingsDestination: '',
  savingsInstitution: '',
  goalId: '',
  // Cartão
  cardName: '',
  isCredit: false,
  cardId: '',
  isInstallment: false,
  installments: '2',
  // Recorrente (receita E despesa)
  isRecurring: false,
  recurringMonths: '12',
}

export default function TransactionForm({
  isOpen,
  onClose,
  transaction,
  initialType = 'expense',
  initialPaymentMethod = 'pix',
  initialCardId = '',
  initialSavingsMovement = 'deposit',
  initialSavingsDestination = '',
  initialSavingsInstitution = '',
  initialGoalId = '',
}) {
  const { createTransaction, editTransaction, addTransactionBatch } = useTransactions()
  const { user } = useAuth()
  const { showNotification } = useNotifications()
  const { categories } = useCategories()
  const { creditCards, loading: creditCardsLoading } = useCreditCards()
  const { goals } = useGoals()
  const accountContext = useAccounts()
  const accounts = accountContext?.accounts || []
  const [accountId, setAccountId] = useState('')
  const [settlement, setSettlement] = useState('unchanged')
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const submittingRef = useRef(false)
  const [attachmentFiles, setAttachmentFiles] = useState([])
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [quickCardOpen, setQuickCardOpen] = useState(false)
  const [installmentEdits, setInstallmentEdits] = useState({})
  const isEditing = !!transaction
  // Compras anteriores à etapa 1.4 continuam na fatura em que já estão.
  const keepsInvoice =
    isEditing && transaction.cardMode !== DIRECT_CARD_MODE && Boolean(transaction.cardId)

  useEffect(() => {
    setAccountId(transaction?.accountId || '')
    setSettlement('unchanged')
    if (transaction) {
      let txType = transaction.type === 'income' ? 'income' : 'expense'
      if (transaction.isSavings) txType = 'savings'
      setForm({
        ...EMPTY_FORM,
        txType,
        amount: maskCurrency(String(Math.round(transaction.amount * 100))),
        description: transaction.description || '',
        categoryId: transaction.categoryId || '',
        date: purchaseDateOf(transaction),
        dueDate: transaction.dueDate || '',
        paymentMethod: transaction.cardId ? 'credit_card' : transaction.paymentMethod || 'pix',
        isCredit: Boolean(transaction.cardId) || transaction.paymentMethod === 'credit_card',
        cardId: transaction.cardId || '',
        cardName: transaction.cardId ? '' : transaction.cardName || '',
        notes: transaction.notes || '',
        savingsMovement: transaction.savingsMovement || 'deposit',
        savingsDestination:
          transaction.savingsDestination ||
          (transaction.isSavings ? UNCLASSIFIED_SAVINGS_DESTINATION : ''),
        savingsInstitution: transaction.savingsInstitution || '',
        goalId: transaction.goalId || '',
        isRecurring: transaction.isRecurring || false,
      })
      setShowAdvanced(Boolean(transaction.dueDate || transaction.notes || transaction.isRecurring))
    } else {
      setForm({
        ...EMPTY_FORM,
        txType: initialType,
        paymentMethod: initialPaymentMethod,
        isCredit: initialPaymentMethod === 'credit_card',
        cardId: initialCardId,
        savingsMovement: initialSavingsMovement,
        savingsDestination: initialSavingsDestination,
        savingsInstitution: initialSavingsInstitution,
        goalId: initialGoalId,
      })
      setShowAdvanced(false)
    }
    setErrors({})
    setAttachmentFiles([])
    setQuickCardOpen(false)
    setInstallmentEdits({})
  }, [
    transaction,
    isOpen,
    initialType,
    initialPaymentMethod,
    initialCardId,
    initialSavingsMovement,
    initialSavingsDestination,
    initialSavingsInstitution,
    initialGoalId,
  ])

  const update = useCallback(
    (field) => (val) => {
      const value = typeof val === 'object' && val?.target ? val.target.value : val
      setForm((f) => {
        const next = { ...f, [field]: value }
        if (field === 'txType') {
          next.categoryId = ''
          next.isRecurring = false
          next.isInstallment = false
          next.isCredit = false
          if (value !== 'savings') {
            next.savingsMovement = 'deposit'
            next.savingsDestination = ''
            next.savingsInstitution = ''
            next.goalId = ''
          }
        }
        if (field === 'paymentMethod') {
          next.isCredit = value === 'credit_card'
          next.isInstallment = false
          if (value !== f.paymentMethod) next.dueDate = ''
          if (value !== 'credit_card') Object.assign(next, { cardId: '', cardName: '' })
        }
        return next
      })
      if (INSTALLMENT_SOURCE_FIELDS.has(field)) setInstallmentEdits({})
      setErrors((e) => ({ ...e, [field]: '', installmentItems: '' }))
    },
    [],
  )

  const isSavings = form.txType === 'savings'
  const isIncome = form.txType === 'income'
  const isExpense = form.txType === 'expense'
  const showCreditFields = isExpense && form.paymentMethod === 'credit_card'
  const eligible = canLinkAccount({
    ...transaction,
    type: isSavings ? 'income' : form.txType,
    cardId: form.paymentMethod === 'credit_card' ? form.cardId : '',
    isCreditPurchase: form.paymentMethod === 'credit_card',
    paymentMethod: form.paymentMethod,
  })
  const series = !isEditing && (form.isInstallment || form.isRecurring)
  const originalAccount = accounts.find((a) => a.id === transaction?.accountId)

  const filteredCategories = isSavings
    ? []
    : categories.filter((c) => c.type === form.txType || c.type === 'both')
  const selectedFormCategory = categories.find((category) => category.id === form.categoryId)
  const categoryReview =
    isEditing && !isSavings
      ? reviewTransactionCategory(
          {
            ...transaction,
            description: form.description,
            notes: form.notes,
            categoryId: form.categoryId,
            categoryName: selectedFormCategory?.name || transaction?.categoryName,
          },
          categories,
        )
      : null

  const validate = () => {
    const errs = {}
    if (!form.amount || parseCurrency(form.amount) <= 0) errs.amount = 'Informe um valor válido'
    if (!isSavings && !form.categoryId) errs.categoryId = 'Selecione uma categoria'
    if (isSavings && !form.savingsDestination.trim())
      errs.savingsDestination = 'Informe onde este dinheiro está guardado'
    if (!form.date) errs.date = 'Data obrigatória'
    if (showCreditFields && !paymentDate && !keepsUnlinked)
      errs.dueDate = 'Informe o dia em que você vai pagar'
    if (isExpense && form.dueDate && form.date && form.dueDate < form.date)
      errs.dueDate = 'O pagamento não pode ser anterior à compra'
    if (form.isInstallment && parseInt(form.installments) < 2)
      errs.installments = 'Mínimo 2 parcelas'
    if (showCreditFields && paymentCard && form.isInstallment && !errs.installments) {
      if (parseInt(form.installments) > 48) errs.installments = 'Máximo 48 parcelas'
      else {
        const invalid = findInvalidInstallment(cardInstallments, form.date)
        if (invalid) errs.installmentItems = invalid
      }
    }
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleAttachmentSelection = (event) => {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    if (!selected.length) return
    try {
      const existing = Array.isArray(transaction?.attachments) ? transaction.attachments.length : 0
      selected.forEach((file, index) =>
        validateReceiptFile(file, existing + attachmentFiles.length + index),
      )
      setAttachmentFiles((files) => [...files, ...selected])
    } catch (error) {
      showNotification(error.message, 'error')
    }
  }

  const handleSubmit = async (e) => {
    e?.preventDefault()
    // Toque duplo: o segundo envio chega antes de o botão bloquear.
    if (submittingRef.current || !validate()) return
    if (
      !eligible &&
      !showCreditFields &&
      accountId &&
      transaction?.accountId &&
      canLinkAccount(transaction)
    ) {
      showNotification(
        'Desvincule a conta antes de alterar para uma movimentação incompatível.',
        'error',
      )
      return
    }
    if (
      eligible &&
      accountId &&
      accountId !== transaction?.accountId &&
      (accountContext?.loading ||
        accountContext?.error ||
        !accounts.some((a) => a.id === accountId && !a.archived))
    ) {
      showNotification('Selecione uma conta ativa.', 'error')
      return
    }
    submittingRef.current = true
    setLoading(true)

    const cat = categories.find((c) => c.id === form.categoryId)
    const baseAmount = parseCurrency(form.amount)

    // Dados base da transação
    const baseData = {
      type: isSavings ? 'income' : form.txType,
      isSavings,
      description:
        form.description.trim() ||
        (isSavings
          ? form.savingsMovement === 'withdrawal'
            ? 'Retirada da reserva'
            : 'Aporte em reserva'
          : ''),
      categoryId: isSavings ? '_savings' : form.categoryId,
      categoryName: isSavings ? 'Poupança' : cat?.name || '',
      categoryColor: isSavings ? '#c49d6b' : cat?.color || '',
      categoryIcon: isSavings ? 'wallet' : cat?.icon || '',
      paymentMethod: form.paymentMethod,
      notes: form.notes.trim(),
      isRecurring: form.isRecurring,
      ...(transaction?.accountId || (eligible && accountId)
        ? {
            // Compra no cartão não sai de conta agora: o vínculo termina ao salvar.
            accountId:
              eligible || (!showCreditFields && accountId === transaction?.accountId)
                ? accountId
                : '',
          }
        : {}),
      ...(eligible && !series && settlement !== 'unchanged'
        ? createPaymentStatusChange(settlement === 'confirmed')
        : {}),
      ...(isSavings
        ? {
            savingsMovement: form.savingsMovement,
            savingsDestination: form.savingsDestination.trim(),
            savingsInstitution: form.savingsInstitution.trim(),
            goalId: form.goalId || '',
          }
        : {}),
    }

    try {
      let savedTransactionId = isEditing ? transaction.id : null
      if (isEditing) {
        let editData

        if (keepsUnlinked) {
          // Sem dado novo de pagamento, a compra antiga continua no mês em que estava.
          editData = {
            ...baseData,
            amount: baseAmount,
            ...(form.date === purchaseDateOf(transaction) ? {} : { date: form.date }),
          }
        } else if (showCreditFields && paymentCard) {
          editData = staysInInvoice
            ? buildCreditTransaction({
                baseData,
                totalAmount: baseAmount,
                purchaseDate: form.date,
                firstDueDate: form.dueDate,
                card: paymentCard,
              })
            : {
                ...buildCardInstallments({
                  baseData,
                  totalAmount: baseAmount,
                  purchaseDate: form.date,
                  firstDueDate: form.dueDate,
                  card: paymentCard,
                })[0],
                ...(transaction.invoiceMonth ? { invoiceMonth: '', invoiceClosingDate: '' } : {}),
              }
        } else {
          editData = {
            ...baseData,
            amount: baseAmount,
            date: form.date,
            dueDate: isExpense ? form.dueDate || '' : '',
          }

          if (form.paymentMethod !== 'credit_card' || !form.cardId) {
            Object.assign(editData, {
              isCreditPurchase: false,
              cardId: '',
              cardMode: '',
              cardName: '',
              cardLast4: '',
              invoiceMonth: '',
            })
          }
        }

        await editTransaction(transaction.id, editData)
      } else if (form.isInstallment && isExpense) {
        const n = parseInt(form.installments)
        const groupId = `${Date.now()}_${Math.random().toString(36).slice(2)}`

        if (showCreditFields && paymentCard) {
          const items = buildCardInstallments({
            baseData,
            totalAmount: baseAmount,
            installments: n,
            purchaseDate: form.date,
            firstDueDate: form.dueDate,
            card: paymentCard,
            groupId,
            overrides: installmentEdits,
          })
          const createdIds = await addTransactionBatch(items)
          savedTransactionId = createdIds?.[0] || null
        } else {
          // Compatibilidade com o fluxo manual anterior, agora sem perda de centavos.
          const amounts = splitInstallmentAmounts(baseAmount, n)
          const items = amounts.map((amount, i) => {
            const d = format(addMonths(new Date(form.date + 'T00:00:00'), i), 'yyyy-MM-dd')
            const dueDate = form.dueDate
              ? format(addMonths(new Date(form.dueDate + 'T00:00:00'), i), 'yyyy-MM-dd')
              : ''

            return {
              ...baseData,
              amount,
              date: d,
              dueDate,
              isInstallment: true,
              installmentNum: i + 1,
              installmentOf: n,
              installmentGroupId: groupId,
              originalAmount: baseAmount,
            }
          })
          const createdIds = await addTransactionBatch(items)
          savedTransactionId = createdIds?.[0] || null
        }
      } else if (form.isRecurring) {
        // Recorrente (receita OU despesa)
        const months = parseInt(form.recurringMonths) || 12
        const groupId = `${Date.now()}_${Math.random().toString(36).slice(2)}`
        const items = Array.from({ length: months }, (_, i) => {
          const recurringDate = format(
            addMonths(new Date(form.date + 'T00:00:00'), i),
            'yyyy-MM-dd',
          )
          const recurringData = {
            ...baseData,
            isRecurring: true,
            recurringGroupId: groupId,
            recurringNum: i + 1,
            recurringOf: months,
          }

          if (showCreditFields && paymentCard) {
            return buildCardInstallments({
              baseData: recurringData,
              totalAmount: baseAmount,
              purchaseDate: recurringDate,
              firstDueDate: shiftDueDate(
                paymentDate,
                i,
                form.dueDate ? undefined : paymentCard.dueDay,
              ),
              card: paymentCard,
            })[0]
          }

          return {
            ...recurringData,
            amount: baseAmount,
            date: recurringDate,
            dueDate:
              isExpense && form.dueDate
                ? format(addMonths(new Date(form.dueDate + 'T00:00:00'), i), 'yyyy-MM-dd')
                : '',
          }
        })
        const createdIds = await addTransactionBatch(items)
        savedTransactionId = createdIds?.[0] || null
      } else {
        if (showCreditFields && paymentCard) {
          savedTransactionId = await createTransaction(
            buildCardInstallments({
              baseData,
              totalAmount: baseAmount,
              purchaseDate: form.date,
              firstDueDate: form.dueDate,
              card: paymentCard,
            })[0],
          )
        } else {
          savedTransactionId = await createTransaction({
            ...baseData,
            amount: baseAmount,
            date: form.date,
            dueDate: isExpense ? form.dueDate || '' : '',
          })
        }
      }
      if (attachmentFiles.length) {
        if (!savedTransactionId || !user?.uid) {
          showNotification(
            'Transação salva, mas os anexos não foram enviados. Verifique o login.',
            'warning',
          )
        } else {
          let failures = 0
          for (const file of attachmentFiles) {
            try {
              await uploadTransactionAttachment(user.uid, savedTransactionId, file, 'transaction')
            } catch (error) {
              failures += 1
              console.error('Falha no comprovante:', error)
            }
          }
          if (failures) {
            showNotification(
              `Transação salva. ${failures} ${failures === 1 ? 'anexo não foi enviado' : 'anexos não foram enviados'}. Adicione-o pelo clipe na lista.`,
              'warning',
            )
          } else {
            showNotification('Comprovantes salvos com a transação.')
          }
        }
      }
      onClose()
    } catch (error) {
      console.error('Erro ao salvar transação:', error)
      showNotification(
        'Não foi possível salvar a transação. Seus dados foram preservados. Tente novamente.',
        'error',
      )
    } finally {
      submittingRef.current = false
      setLoading(false)
    }
  }

  const activeCreditCards = creditCards.filter((card) => card.active !== false)
  // Cartão excluído: a compra guarda nome e dias suficientes para continuar editável.
  const removedCard =
    form.cardId && form.cardId === transaction?.cardId
      ? {
          id: transaction.cardId,
          name: transaction.cardName || 'Cartão removido',
          last4: transaction.cardLast4,
          closingDay: transaction.cardClosingDay,
          dueDay: transaction.cardDueDay,
          active: false,
        }
      : undefined
  const selectedCreditCard = creditCards.find((card) => card.id === form.cardId) || removedCard
  const selectableCards =
    selectedCreditCard?.active === false
      ? [...activeCreditCards, selectedCreditCard]
      : activeCreditCards
  // Sem cadastro (ex.: cartão de outra pessoa), vale a data de pagamento informada.
  const paymentCard =
    selectedCreditCard ||
    (!form.cardId && form.dueDate ? { id: '', name: form.cardName.trim() } : null)
  const staysInInvoice = keepsInvoice && Boolean(selectedCreditCard)
  const paymentDate =
    form.dueDate ||
    (showCreditFields && selectedCreditCard?.dueDay && form.date
      ? calculateInvoiceSchedule(form.date, selectedCreditCard).dueDate
      : '')
  // Compra antiga sem cartão nem pagamento informado: só muda se a pessoa preencher.
  const keepsUnlinked =
    isEditing &&
    showCreditFields &&
    transaction.paymentMethod === 'credit_card' &&
    transaction.cardMode !== DIRECT_CARD_MODE &&
    !transaction.cardId &&
    !form.cardId &&
    form.dueDate === (transaction.dueDate || '') &&
    form.cardName === (transaction.cardName || '')
  const cardInstallments =
    showCreditFields && paymentCard && form.date
      ? previewCardInstallments({
          totalAmount: parseCurrency(form.amount),
          installments: form.isInstallment ? form.installments : 1,
          purchaseDate: form.date,
          firstDueDate: form.dueDate,
          card: paymentCard,
          overrides: form.isInstallment ? installmentEdits : {},
        })
      : []
  const showRecurringField = (isIncome || isExpense) && !isEditing

  const btnLabel = () => {
    if (isEditing) return 'Salvar alterações'
    if (form.isInstallment) return `Criar ${form.installments} parcelas`
    if (form.isRecurring) return `Criar ${form.recurringMonths} meses`
    if (isSavings)
      return form.savingsMovement === 'withdrawal' ? 'Registrar retirada' : 'Registrar aporte'
    return 'Adicionar'
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Editar transação' : 'Nova transação'}
      size="sm"
      closeOnBackdrop={false}
      closeOnEscape
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" fullWidth onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" fullWidth loading={loading} onClick={handleSubmit}>
            {btnLabel()}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {(eligible || transaction?.accountId) && (
          <section className="space-y-2">
            <label htmlFor="transaction-account">Conta vinculada (opcional)</label>
            <select
              id="transaction-account"
              className="w-full rounded-lg bg-[--bg-surface] border border-[--border-default] p-2"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              disabled={accountContext?.loading || Boolean(accountContext?.error)}
            >
              <option value="">Sem conta vinculada</option>
              {accounts
                .filter((a) => eligible && !a.archived)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              {transaction?.accountId && (!originalAccount || originalAccount.archived) && (
                <option value={transaction.accountId} disabled>
                  {originalAccount?.name || 'Conta indisponível'} (histórico)
                </option>
              )}
            </select>
            {accountContext?.error && (
              <p role="alert">Contas indisponíveis. Tente novamente na página Contas.</p>
            )}
            {accountId && (
              <p className="text-xs">Confira se o movimento já compõe o saldo inicial declarado.</p>
            )}
            {eligible && !series && (
              <>
                <label htmlFor="transaction-settlement">Confirmação de realização</label>
                <select
                  id="transaction-settlement"
                  className="w-full rounded-lg bg-[--bg-surface] border border-[--border-default] p-2"
                  value={settlement}
                  onChange={(e) => setSettlement(e.target.value)}
                >
                  <option value="unchanged">
                    {transaction
                      ? `Manter estado: ${{ unknown: 'Não confirmado', confirmed: 'Confirmado', pending: 'Pendente', partial: 'Parcial', cancelled: 'Cancelado' }[accountSettlementState(transaction)]}`
                      : 'Não confirmar agora'}
                  </option>
                  <option value="confirmed">
                    {isSavings
                      ? form.savingsMovement === 'withdrawal'
                        ? 'Confirmar retirada'
                        : 'Confirmar aporte'
                      : isExpense
                        ? 'Confirmar pagamento'
                        : 'Confirmar recebimento'}
                  </option>
                  <option value="pending">Marcar como pendente</option>
                </select>
              </>
            )}
            {series && (
              <p className="text-xs">Confirme cada ocorrência individualmente após salvar.</p>
            )}
          </section>
        )}
        {/* Arquivos opcionais. Em séries, vinculados à primeira parcela. */}
        <section className="rounded-xl border border-[--border-default] bg-[--bg-subtle] p-3">
          <p className="flex items-center gap-2 text-xs font-bold text-[--text-primary]">
            <Paperclip size={15} className="text-[--text-brand]" aria-hidden="true" />
            Comprovantes (opcional)
          </p>
          <p className="mt-1 text-xs text-[--text-tertiary]">
            PDF, foto, planilha ou documento. Até 2 MB por arquivo e seis por transação.
            {!isEditing && (form.isInstallment || form.isRecurring)
              ? ' Em séries, os arquivos ficam vinculados à primeira parcela ou ocorrência.'
              : ''}
          </p>
          <label className="mt-2 flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-dashed border-[--border-strong] px-3 text-xs font-semibold text-[--text-brand] hover:bg-[--bg-hover]">
            Selecionar arquivos
            <input
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT}
              aria-label="Selecionar comprovantes da transação"
              className="sr-only"
              disabled={loading}
              onChange={handleAttachmentSelection}
            />
          </label>
          {attachmentFiles.length > 0 && (
            <ul className="mt-2 space-y-1" aria-label="Arquivos aguardando envio">
              {attachmentFiles.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  className="flex min-w-0 items-center gap-2 text-xs text-[--text-secondary]"
                >
                  <Paperclip size={12} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <button
                    type="button"
                    aria-label={`Remover ${file.name}`}
                    disabled={loading}
                    onClick={() =>
                      setAttachmentFiles((files) =>
                        files.filter((_, position) => position !== index),
                      )
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[--bg-hover]"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {isEditing &&
            Array.isArray(transaction.attachments) &&
            transaction.attachments.length > 0 && (
              <p className="mt-2 text-xs font-medium text-[--text-brand]">
                {transaction.attachments.length} arquivo(s) já vinculado(s). Consulte ou remova pelo
                clipe na lista.
              </p>
            )}
        </section>

        {/* Tipo */}
        <div className="grid grid-cols-3 gap-2 p-1 bg-[--bg-hover] rounded-xl">
          {TX_TYPES.map(({ id, label, icon, color }) => (
            <button
              key={id}
              type="button"
              onClick={() => update('txType')(id)}
              aria-pressed={form.txType === id}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs font-semibold transition-all duration-150
                ${
                  form.txType === id
                    ? color === 'danger'
                      ? 'bg-[--danger-bg]  text-[--danger-text]  border border-[--danger-border]  shadow-sm'
                      : color === 'success'
                        ? 'bg-[--success-bg] text-[--success-text] border border-[--success-border] shadow-sm'
                        : 'bg-[--brand-50]   text-[--brand-700]    border border-[--brand-200]     shadow-sm'
                    : 'text-[--text-tertiary] hover:text-[--text-secondary]'
                }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {/* Valor */}
        <CurrencyInput
          id="transaction-amount"
          label="Valor"
          required
          value={form.amount}
          onChange={update('amount')}
          error={errors.amount}
        />

        {isSavings && (
          <div className="space-y-3 rounded-2xl border border-[--brand-200] bg-[--brand-50] p-3">
            <div className="flex items-center gap-2">
              <PiggyBank size={14} className="text-[--brand-600]" />
              <div>
                <p className="text-xs font-bold text-[--brand-700]">Poupança e Reservas</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[--brand-600]">
                  Registre o movimento e identifique onde o dinheiro está. Poupança continua
                  separada de receitas e despesas.
                </p>
              </div>
            </div>

            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-[--text-secondary]">
                Movimento
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['deposit', 'Guardar'],
                  ['withdrawal', 'Retirar'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => update('savingsMovement')(value)}
                    aria-pressed={form.savingsMovement === value}
                    className={`min-h-10 rounded-xl border px-3 text-xs font-bold transition-colors ${
                      form.savingsMovement === value
                        ? 'border-[--brand-400] bg-[--bg-elevated] text-[--text-primary]'
                        : 'border-[--border-default] text-[--text-tertiary] hover:bg-[--bg-hover]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <Input
              label="Onde está guardado?"
              placeholder="Ex: Caixinha Reserva de Emergência"
              value={form.savingsDestination}
              onChange={update('savingsDestination')}
              error={errors.savingsDestination}
              required
            />

            <Input
              label="Instituição (opcional)"
              placeholder="Ex: Nubank, Inter, Itaú"
              value={form.savingsInstitution}
              onChange={update('savingsInstitution')}
            />

            <label className="grid gap-1.5 text-sm font-medium text-[--text-secondary]">
              Vincular a uma meta (opcional)
              <select
                value={form.goalId}
                onChange={update('goalId')}
                className="min-h-11 rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
              >
                <option value="">Nenhuma meta</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Descrição */}
        <Input
          label="Descrição"
          placeholder={isSavings ? 'Ex: Reserva de emergência' : 'Ex: Almoço no restaurante'}
          value={form.description}
          onChange={update('description')}
          icon={<FileText size={15} />}
        />

        {/* Categorias (não poupança) */}
        {!isSavings && (
          <fieldset>
            <legend className="text-sm font-medium text-[--text-secondary] block mb-1.5">
              Categoria <span className="text-[--danger-text]">*</span>
            </legend>
            {categoryReview && (
              <div className="mb-2 rounded-xl border border-[--warning-border] bg-[--warning-bg] p-3">
                <p className="text-xs font-bold text-[--warning-text]">
                  Classificação para revisar
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[--warning-text]">
                  {categoryReview.reason}
                </p>
                {categoryReview.kind === 'missing_category' ? (
                  <p className="mt-2 text-xs font-semibold text-[--warning-text]">
                    Escolha uma categoria abaixo para concluir a revisão.
                  </p>
                ) : categoryReview.suggestedCategoryId ? (
                  <button
                    type="button"
                    onClick={() => update('categoryId')(categoryReview.suggestedCategoryId)}
                    className="mt-2 min-h-9 rounded-lg border border-[--warning-border] px-2.5 text-xs font-bold text-[--warning-text]"
                  >
                    Aplicar sugestão: {categoryReview.suggestedCategoryName}
                  </button>
                ) : (
                  <Link
                    to="/categories"
                    className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-[--warning-border] px-2.5 text-xs font-bold text-[--warning-text]"
                  >
                    Criar categoria: {categoryReview.suggestedCategoryName}
                  </Link>
                )}
              </div>
            )}
            {errors.categoryId && (
              <p id="transaction-category-error" className="text-xs text-[--danger-text] mb-1">
                {errors.categoryId}
              </p>
            )}
            <div
              className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto pr-1 min-[390px]:grid-cols-3 sm:grid-cols-4
              scrollbar-thin scrollbar-thumb-[--border-default] scrollbar-track-transparent"
            >
              {filteredCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => update('categoryId')(cat.id)}
                  aria-pressed={form.categoryId === cat.id}
                  aria-describedby={errors.categoryId ? 'transaction-category-error' : undefined}
                  className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition-all duration-150
                    ${
                      form.categoryId === cat.id
                        ? 'border-[--brand-500] bg-[--brand-50] shadow-sm'
                        : 'border-[--border-default] hover:border-[--border-strong] hover:bg-[--bg-hover]'
                    }`}
                >
                  <CategoryIcon category={cat} size={20} />
                  <span className="text-xs font-medium text-[--text-secondary] leading-tight">
                    {cat.name}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {/* Data + Pagamento */}
        <div className="transaction-date-payment-grid grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
          <Input
            label={showCreditFields ? 'Data da compra' : 'Data'}
            type="date"
            value={form.date}
            onChange={update('date')}
            icon={<Calendar size={15} />}
            error={errors.date}
            required
          />
          {!isSavings && (
            <div>
              <label
                htmlFor="transaction-payment-method"
                className="text-sm font-medium text-[--text-secondary] block mb-1.5"
              >
                Pagamento
              </label>
              <select
                id="transaction-payment-method"
                value={form.paymentMethod}
                onChange={update('paymentMethod')}
                className="w-full bg-[--bg-surface] border border-[--border-default] rounded-xl px-3 py-3
                  text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500] text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Campos de cartão de crédito */}
        <AnimatePresence>
          {showCreditFields && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="p-3 rounded-xl bg-[--brand-50] border border-[--brand-200] space-y-3">
                <div className="flex items-center gap-2">
                  <CreditCard size={13} className="text-[--brand-600]" />
                  <span className="text-xs font-bold text-[--brand-700]">Cartão de Crédito</span>
                </div>
                <div>
                  <Input
                    label={
                      form.isInstallment
                        ? 'Quando paga a primeira parcela?'
                        : 'Quando você vai pagar?'
                    }
                    type="date"
                    value={paymentDate}
                    onChange={update('dueDate')}
                    icon={<Calendar size={15} />}
                    error={errors.dueDate}
                  />
                  <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
                    {keepsUnlinked && !form.dueDate
                      ? 'Sem esta data, a compra continua no mês em que foi feita.'
                      : 'A compra entra no mês deste pagamento.'}
                    {selectedCreditCard &&
                      !form.dueDate &&
                      ` Sugerimos o vencimento do cartão ${selectedCreditCard.name}.`}
                  </p>
                </div>

                {selectableCards.length > 0 && (
                  <div>
                    <label
                      htmlFor="transaction-credit-card"
                      className="mb-1.5 block text-sm font-medium text-[--text-secondary]"
                    >
                      Qual cartão?
                    </label>
                    <select
                      id="transaction-credit-card"
                      value={form.cardId}
                      onChange={update('cardId')}
                      className="w-full rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 py-3 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                    >
                      <option value="">Outro cartão, sem cadastrar</option>
                      {selectableCards.map((card) => (
                        <option key={card.id} value={card.id}>
                          {card.name}
                          {card.last4 ? ` •••• ${card.last4}` : ''}
                          {card.active === false ? ' (inativo)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {creditCardsLoading && (
                  <p className="text-xs text-[--text-tertiary]">Carregando cartões…</p>
                )}
                {!form.cardId && !quickCardOpen && (
                  <Input
                    label="De quem é o cartão? (opcional)"
                    placeholder="Ex.: Cartão da Ana"
                    maxLength={60}
                    value={form.cardName}
                    onChange={update('cardName')}
                  />
                )}
                {!creditCardsLoading && !quickCardOpen && (
                  <button
                    type="button"
                    onClick={() => setQuickCardOpen(true)}
                    className="min-h-11 text-left text-xs font-bold text-[--brand-700] underline-offset-2 hover:underline"
                  >
                    Cadastrar um cartão meu
                  </button>
                )}
                {quickCardOpen && (
                  <QuickCreditCardForm
                    onCreated={(id) => {
                      setForm((current) => ({ ...current, cardId: id, cardName: '' }))
                      setQuickCardOpen(false)
                    }}
                    onCancel={() => setQuickCardOpen(false)}
                  />
                )}

                {cardInstallments.length > 0 && (
                  <p className="text-xs leading-relaxed text-[--text-secondary]">
                    {staysInInvoice
                      ? 'Esta compra continua na fatura em que já estava.'
                      : `Compra em ${formatTransactionIsoDate(form.date)}, com ${
                          form.isInstallment ? 'primeiro pagamento' : 'pagamento'
                        } em ${formatTransactionIsoDate(cardInstallments[0].dueDate)}. ${
                          form.isInstallment ? 'Cada parcela conta' : 'Conta'
                        } como despesa no mês da data de pagamento.`}
                  </p>
                )}
                {!isEditing && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isInstallment}
                      onChange={(e) => update('isInstallment')(e.target.checked)}
                      className="w-4 h-4 rounded accent-[--brand-600]"
                    />
                    <Layers size={13} className="text-[--brand-500]" />
                    <span className="text-sm font-medium text-[--brand-700]">Parcelado</span>
                  </label>
                )}
                <AnimatePresence>
                  {form.isInstallment && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden space-y-2"
                    >
                      <Input
                        label="Número de parcelas"
                        type="number"
                        min="2"
                        max="48"
                        placeholder="Ex: 12"
                        value={form.installments}
                        onChange={update('installments')}
                        error={errors.installments}
                      />
                      <CardInstallmentsEditor
                        items={cardInstallments}
                        total={parseCurrency(form.amount)}
                        maskAmount={(amount) => maskCurrency(String(Math.round(amount * 100)))}
                        onChange={(index, change) => {
                          setInstallmentEdits((edits) => ({
                            ...edits,
                            [index]: { ...edits[index], ...change },
                          }))
                          setErrors((current) => ({ ...current, installmentItems: '' }))
                        }}
                        error={errors.installmentItems}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setShowAdvanced((current) => !current)}
          aria-expanded={showAdvanced}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-[--border-default] bg-[--bg-subtle] px-3 py-2.5 text-left transition-colors hover:border-[--border-strong] hover:bg-[--bg-hover]"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[--text-primary]">Mais opções</p>
            <p className="mt-0.5 text-xs text-[--text-tertiary]">
              {isSavings
                ? 'Observações adicionais'
                : isExpense
                  ? 'Vencimento, recorrência e observações'
                  : 'Recorrência e observações'}
            </p>
          </div>
          <ChevronDown
            size={16}
            className={`flex-shrink-0 text-[--text-tertiary] transition-transform ${
              showAdvanced ? 'rotate-180' : ''
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="space-y-4 rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-3">
                {isExpense && !showCreditFields && (
                  <Input
                    label="Vencimento (opcional)"
                    type="date"
                    value={form.dueDate}
                    onChange={update('dueDate')}
                    icon={<Calendar size={15} />}
                  />
                )}

                {showRecurringField && (
                  <div
                    className={`rounded-xl border p-3 ${
                      isIncome
                        ? 'border-[--success-border] bg-[--success-bg]'
                        : 'border-[--warning-border] bg-[--warning-bg]'
                    }`}
                  >
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={form.isRecurring}
                        onChange={(e) => update('isRecurring')(e.target.checked)}
                        className="h-4 w-4 rounded accent-[--brand-600]"
                      />
                      <RefreshCw
                        size={13}
                        className={isIncome ? 'text-[--success-icon]' : 'text-[--warning-icon]'}
                      />
                      <span
                        className={`text-sm font-medium ${
                          isIncome ? 'text-[--success-text]' : 'text-[--warning-text]'
                        }`}
                      >
                        {isIncome
                          ? 'Receita fixa — repetir mensalmente'
                          : 'Despesa fixa — repetir mensalmente'}
                      </span>
                    </label>

                    <AnimatePresence initial={false}>
                      {form.isRecurring && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-3 space-y-2 overflow-hidden"
                        >
                          <Input
                            label="Repetir por quantos meses"
                            type="number"
                            min="2"
                            max="120"
                            placeholder="Ex: 12"
                            value={form.recurringMonths}
                            onChange={update('recurringMonths')}
                          />
                          <p
                            className={`text-xs ${
                              isIncome ? 'text-[--success-text]' : 'text-[--warning-text]'
                            }`}
                          >
                            {form.recurringMonths || 0} lançamentos serão criados automaticamente.
                            {isExpense && ' Ex: aluguel, academia, streaming.'}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="transaction-notes"
                    className="mb-1.5 block text-sm font-medium text-[--text-secondary]"
                  >
                    Observações
                  </label>
                  <textarea
                    id="transaction-notes"
                    placeholder="Notas adicionais (opcional)..."
                    value={form.notes}
                    onChange={update('notes')}
                    rows={2}
                    className="w-full resize-none rounded-xl border border-[--border-default] bg-[--bg-surface] px-4 py-2.5 text-sm text-[--text-primary] placeholder:text-[--text-tertiary] transition-all hover:border-[--border-strong] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  )
}
