import { accountSettlementState, canLinkAccount } from '../domain/accountTransactions'
// src/contexts/AppContext.jsx
import React, {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useCallback,
  useRef,
  useState,
} from 'react'
import { useAuth } from './AuthContext'
import {
  onTransactionsChange,
  getCategories,
  getGoals,
  getBudgets,
  addTransaction,
  updateTransaction,
  loadPaymentOperations,
  deleteTransaction,
  onInvoiceEventsChange,
  addInvoiceEvent,
  addTransactionBatch as fbAddBatch,
  deleteTransactionBatch as fbDeleteBatch,
  commitTransactionSeriesOperation as fbCommitSeries,
  getCreditCards,
  addCreditCard,
  updateCreditCard,
  deleteCreditCard,
  addCategory,
  updateCategory,
  deleteCategory,
  addGoal,
  updateGoal,
  deleteGoal,
  setBudget,
  deleteBudget,
} from '../repositories/appRepository'
import {
  calculateCurrentBalance,
  summarizeTransactions,
  transactionsForMonth,
  getFinancialActivityDate,
} from '../domain/finance'
import { describeSavedPurchase } from '../domain/transactionDates'
import { enqueueBudgetNotification } from '../services/notificationService'
import { E2E_MODE } from '../e2e/runtime'
import { createE2EAppState } from '../e2e/fixtures'
import {
  createPaymentStatusChange,
  ensureTransactionPaymentDefaults,
} from '../domain/paymentControl'
import { createIntentKeys } from '../domain/paymentIntents'

// Perda de resposta não prova que a gravação falhou; a chave da intenção torna a repetição segura.
const PAYMENT_RETRY =
  'A confirmação não chegou. Se a lista ainda não mudou, tente de novo; não haverá duplicidade.'

const NotificationsContext = createContext({
  notifications: [],
  showNotification: () => {},
  dismissNotification: () => {},
})
export const useNotifications = () => useContext(NotificationsContext)

export const NotificationsProvider = ({ children }) => {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState(() =>
    E2E_MODE ? createE2EAppState().notifications : [],
  )

  useEffect(() => {
    setNotifications([])
  }, [user?.uid])

  const dismissNotification = useCallback((id) => {
    setNotifications((current) => current.filter((notification) => notification.id !== id))
  }, [])

  const showNotification = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random()
    setNotifications((current) => [...current, { id, message, kind: type }])
    setTimeout(() => {
      setNotifications((current) => current.filter((notification) => notification.id !== id))
    }, 6000)
  }, [])

  return (
    <NotificationsContext.Provider value={{ notifications, showNotification, dismissNotification }}>
      {children}
    </NotificationsContext.Provider>
  )
}

const BudgetsContext = createContext({ budgets: [], loading: true })
export const useBudgets = () => useContext(BudgetsContext)

export const BudgetsProvider = ({ children }) => {
  const { user } = useAuth()
  const { showNotification } = useNotifications()
  const [budgets, setBudgets] = useState(() => (E2E_MODE ? createE2EAppState().budgets : null))

  useEffect(() => {
    if (E2E_MODE) return undefined
    if (!user?.uid) {
      setBudgets([])
      return undefined
    }

    setBudgets(null)
    getBudgets(user.uid)
      .then(setBudgets)
      .catch((error) => {
        console.error('[Meu Real] orçamentos:', error)
        setBudgets([])
      })

    return undefined
  }, [user?.uid])

  const refreshBudgets = useCallback(async () => {
    if (!user?.uid) return
    try {
      setBudgets(await getBudgets(user.uid))
    } catch (error) {
      console.error('[Meu Real] refreshBudgets:', error.code)
    }
  }, [user?.uid])

  const saveBudget = useCallback(
    async (categoryId, amount, monthKey) => {
      if (!user?.uid) return
      try {
        const items = Array.isArray(categoryId) ? categoryId : [{ categoryId, amount }]
        await Promise.all(
          items.map((item) => setBudget(user.uid, item.categoryId, item.amount, monthKey)),
        )
        await refreshBudgets()
        showNotification('Orçamento salvo e vigente a partir deste mês!')
      } catch (error) {
        showNotification('Erro ao salvar.', 'error')
        throw error
      }
    },
    [user?.uid, showNotification, refreshBudgets],
  )

  const removeBudget = useCallback(
    async (categoryId, monthKey, budgetId = '') => {
      if (!user?.uid) return
      try {
        await deleteBudget(user.uid, categoryId, monthKey, budgetId)
        await refreshBudgets()
        showNotification('Orçamento encerrado a partir deste mês.', 'info')
      } catch (error) {
        showNotification('Erro ao remover orçamento.', 'error')
        throw error
      }
    },
    [user?.uid, showNotification, refreshBudgets],
  )

  return (
    <BudgetsContext.Provider
      value={{
        budgets: budgets ?? [],
        loading: budgets === null,
        saveBudget,
        removeBudget,
      }}
    >
      {children}
    </BudgetsContext.Provider>
  )
}

const GoalsContext = createContext({ goals: [], loading: true })
export const useGoals = () => useContext(GoalsContext)

export const GoalsProvider = ({ children, userId }) => {
  const { showNotification } = useNotifications()
  const [goals, setGoals] = useState(() => (E2E_MODE ? createE2EAppState().goals : null))

  useEffect(() => {
    if (E2E_MODE) return undefined
    if (!userId) {
      setGoals([])
      return undefined
    }

    setGoals(null)
    getGoals(userId)
      .then(setGoals)
      .catch((error) => {
        console.error('[Meu Real] metas:', error)
        setGoals([])
      })

    return undefined
  }, [userId])

  const mutateGoal = async (action, message, type, e2eMutation) => {
    if (!userId) return
    try {
      if (E2E_MODE) {
        setGoals((current) => e2eMutation(current ?? []))
      } else {
        await action()
        setGoals(await getGoals(userId))
      }
      showNotification(message, type)
    } catch (error) {
      showNotification('Erro na meta.', 'error')
      throw error
    }
  }

  const createGoal = (data) =>
    mutateGoal(
      () => addGoal(userId, data),
      'Meta criada!',
      'success',
      (current) => [
        ...current,
        {
          ...data,
          id: `e2e-goal-${Date.now()}`,
          createdAt: new Date().toISOString(),
        },
      ],
    )

  const editGoal = (id, data) =>
    mutateGoal(
      () => updateGoal(userId, id, data),
      'Meta salva!',
      'success',
      (current) => current.map((goal) => (goal.id === id ? { ...goal, ...data } : goal)),
    )

  const removeGoal = (id) =>
    mutateGoal(
      () => deleteGoal(userId, id),
      'Meta removida.',
      'info',
      (current) => current.filter((goal) => goal.id !== id),
    )

  return (
    <GoalsContext.Provider
      value={{
        goals: goals ?? [],
        loading: goals === null,
        createGoal,
        editGoal,
        removeGoal,
      }}
    >
      {children}
    </GoalsContext.Provider>
  )
}

const CategoriesContext = createContext({ categories: [], loading: true })
export const useCategories = () => useContext(CategoriesContext)

export const CategoriesProvider = ({ children, userId }) => {
  const { showNotification } = useNotifications()
  const [categories, setCategories] = useState(() =>
    E2E_MODE ? createE2EAppState().categories : null,
  )

  useEffect(() => {
    if (E2E_MODE) return undefined
    if (!userId) {
      setCategories([])
      return undefined
    }

    setCategories(null)
    getCategories(userId)
      .then(setCategories)
      .catch((error) => {
        console.error('[Meu Real] categorias:', error)
        setCategories([])
      })

    return undefined
  }, [userId])

  const mutateCategory = async (action, message, type) => {
    if (!userId) return
    try {
      await action()
      setCategories(await getCategories(userId))
      showNotification(message, type)
    } catch (error) {
      showNotification('Erro na categoria.', 'error')
      throw error
    }
  }

  return (
    <CategoriesContext.Provider
      value={{
        categories: categories ?? [],
        loading: categories === null,
        createCategory: (data) =>
          mutateCategory(() => addCategory(userId, data), 'Categoria criada!'),
        editCategory: (id, data) =>
          mutateCategory(() => updateCategory(userId, id, data), 'Categoria salva!'),
        removeCategory: (id) =>
          mutateCategory(() => deleteCategory(userId, id), 'Categoria removida.', 'info'),
      }}
    >
      {children}
    </CategoriesContext.Provider>
  )
}

const CreditCardsContext = createContext({ creditCards: [], loading: true })
export const useCreditCards = () => useContext(CreditCardsContext)

export const CreditCardsProvider = ({ children, userId }) => {
  const { showNotification } = useNotifications()
  const [creditCards, setCreditCards] = useState(() =>
    E2E_MODE ? createE2EAppState().creditCards : null,
  )

  useEffect(() => {
    if (E2E_MODE) return undefined
    if (!userId) {
      setCreditCards([])
      return undefined
    }

    setCreditCards(null)
    getCreditCards(userId)
      .then(setCreditCards)
      .catch((error) => {
        console.error('[Meu Real] cartões:', error)
        setCreditCards([])
      })

    return undefined
  }, [userId])

  const mutateCreditCard = async (action, message, type) => {
    if (!userId) return undefined
    try {
      const result = await action()
      setCreditCards(await getCreditCards(userId))
      showNotification(message, type)
      return result
    } catch (error) {
      showNotification('Erro no cartão.', 'error')
      throw error
    }
  }

  return (
    <CreditCardsContext.Provider
      value={{
        creditCards: creditCards ?? [],
        loading: creditCards === null,
        createCreditCard: (data) =>
          mutateCreditCard(() => addCreditCard(userId, data), 'Cartão cadastrado!'),
        editCreditCard: (id, data) =>
          mutateCreditCard(() => updateCreditCard(userId, id, data), 'Cartão salvo!'),
        removeCreditCard: (id) =>
          mutateCreditCard(() => deleteCreditCard(userId, id), 'Cartão removido.', 'info'),
      }}
    >
      {children}
    </CreditCardsContext.Provider>
  )
}

const InvoiceEventsContext = createContext({ invoiceEvents: [], loading: true })
export const useInvoiceEvents = () => useContext(InvoiceEventsContext)

export const InvoiceEventsProvider = ({ children, userId }) => {
  const { showNotification } = useNotifications()
  const [invoiceEvents, setInvoiceEvents] = useState(() =>
    E2E_MODE ? createE2EAppState().invoiceEvents : null,
  )
  const intents = useRef(null)
  intents.current ??= createIntentKeys()

  useEffect(() => {
    if (E2E_MODE) return undefined
    if (!userId) {
      setInvoiceEvents([])
      return undefined
    }

    setInvoiceEvents(null)
    return onInvoiceEventsChange(userId, setInvoiceEvents)
  }, [userId])

  const createInvoiceEvent = async (data) => {
    if (!userId) throw new Error('Usuário não autenticado.')

    try {
      let id
      if (data.type === 'payment' || data.type === 'reversal') {
        const intent = JSON.stringify([userId, data])
        const { recordInvoicePayment } = await loadPaymentOperations()
        id = await recordInvoicePayment(userId, intents.current.get(intent), data)
        intents.current.clear(intent)
      } else {
        id = await addInvoiceEvent(userId, data)
      }
      showNotification(
        data.type === 'payment'
          ? 'Pagamento registrado na fatura.'
          : data.type === 'reversal'
            ? 'Estorno registrado na fatura.'
            : data.type === 'adjustment'
              ? 'Ajuste registrado na fatura.'
              : 'Fatura marcada como fechada.',
      )
      return id
    } catch (error) {
      showNotification(
        error.userMessage || 'Não foi possível registrar o evento da fatura.',
        'error',
      )
      throw error
    }
  }

  return (
    <InvoiceEventsContext.Provider
      value={{
        invoiceEvents: invoiceEvents ?? [],
        loading: invoiceEvents === null,
        createInvoiceEvent,
      }}
    >
      {children}
    </InvoiceEventsContext.Provider>
  )
}

const TransactionsContext = createContext({ transactions: [], loading: true })
export const useTransactions = () => useContext(TransactionsContext)

const transactionsInitialState = {
  transactions: [],
  loading: {
    transactions: true,
  },
}

function transactionsReducer(state, action) {
  switch (action.type) {
    case 'SET_TRANSACTIONS':
      return {
        ...state,
        transactions: action.payload,
        uid: action.uid,
        loading: { ...state.loading, transactions: false },
      }
    case 'E2E_ADD_TRANSACTION':
      return { ...state, transactions: [action.payload, ...state.transactions] }
    case 'E2E_ADD_TRANSACTION_BATCH':
      return { ...state, transactions: [...action.payload, ...state.transactions] }
    case 'E2E_UPDATE_TRANSACTION':
      return {
        ...state,
        transactions: state.transactions.map((transaction) =>
          transaction.id === action.payload.id
            ? { ...transaction, ...action.payload.data }
            : transaction,
        ),
      }
    case 'E2E_REPLACE_TRANSACTION':
      return {
        ...state,
        transactions: state.transactions.map((transaction) =>
          transaction.id === action.payload.id ? action.payload : transaction,
        ),
      }
    case 'E2E_REMOVE_TRANSACTION':
      return {
        ...state,
        transactions: state.transactions.filter((transaction) => transaction.id !== action.payload),
      }
    case 'E2E_COMMIT_SERIES': {
      const { updates = [], deletes = [] } = action.operation
      const changes = new Map(updates.map(({ id, data }) => [id, data]))
      return {
        ...state,
        transactions: state.transactions
          .filter(({ id }) => !deletes.includes(id))
          .map((item) => (changes.has(item.id) ? { ...item, ...changes.get(item.id) } : item)),
      }
    }
    case 'RESET':
      return { ...transactionsInitialState }
    default:
      return state
  }
}

// A fila está persistida no Firestore; falhas não anulam uma exclusão concluída.
const recoverReceiptChunks = (uid) =>
  import('../services/receiptCleanup')
    .then((module) => module.resumeReceiptCleanup(uid))
    .catch(console.warn)

export const TransactionsProvider = ({ children }) => {
  const { user } = useAuth()
  const { budgets } = useBudgets()
  const [state, dispatch] = useReducer(transactionsReducer, undefined, () => {
    if (E2E_MODE) {
      return {
        transactions: createE2EAppState().transactions,
        loading: { transactions: false },
      }
    }
    return transactionsInitialState
  })
  const stateRef = useRef(state)
  stateRef.current = state
  const settlementIntents = useRef(null)
  settlementIntents.current ??= createIntentKeys()

  const { showNotification } = useNotifications()

  // ── Carrega dados ao logar ──
  useEffect(() => {
    if (E2E_MODE) return undefined

    if (!user?.uid) {
      dispatch({ type: 'RESET' })
      return
    }
    const uid = user.uid
    dispatch({ type: 'RESET' })
    recoverReceiptChunks(uid)

    // Categorias padrão são lidas da coleção global; sua criação é administrativa.

    // Listener em tempo real para transações
    const unsubTx = onTransactionsChange(uid, (txs) =>
      dispatch({ type: 'SET_TRANSACTIONS', payload: txs, uid }),
    )
    return () => {
      if (typeof unsubTx === 'function') unsubTx()
    }
  }, [user?.uid])

  // ── Alerta de orçamento ──
  const checkBudgetAlert = useCallback(
    // Aceita um lançamento ou uma lista; `ids` evita somar o que a lista em memória já contém.
    async (saved, ids) => {
      const items = [saved].flat()
      const expenses = items.filter(
        (item) => item.type === 'expense' && !item.isSavings && item.paymentStatus !== 'cancelled',
      )
      if (!expenses.length) return

      const { budgetMonthKey, getBudgetForMonth, getBudgetSpent, getBudgetTransactionMonth } =
        await import('../domain/budgetPeriods')
      const monthKey = budgetMonthKey()
      const savedIds = new Set([ids].flat())
      const transactions = [
        ...stateRef.current.transactions.filter(({ id }) => !savedIds.has(id)),
        ...items,
      ]
      // Um aviso por categoria, mesmo ao importar muitos lançamentos.
      const categories = new Map(
        expenses
          .filter((item) => getBudgetTransactionMonth(item) === monthKey)
          .map((item) => [item.categoryId, item.categoryName]),
      )

      categories.forEach((categoryName, categoryId) => {
        const budget = getBudgetForMonth(budgets, categoryId, monthKey, monthKey)
        if (!budget) return

        const spent = getBudgetSpent(transactions, categoryId, monthKey)
        const pct = (spent / budget.amount) * 100

        let threshold = null
        let notificationType = 'info'
        let notificationMessage = ''

        if (pct > 100) {
          threshold = 'over'
          notificationType = 'error'
          notificationMessage = `Orçamento de ${categoryName} excedido (${pct.toFixed(0)}%).`
        } else if (pct >= 100) {
          threshold = 100
          notificationType = 'error'
          notificationMessage = `⛔ Limite de ${categoryName} atingido!`
        } else if (pct >= 90) {
          threshold = 90
          notificationType = 'warning'
          notificationMessage = `⚠️ ${pct.toFixed(0)}% do orçamento de ${categoryName} atingido!`
        } else if (pct >= 70) {
          threshold = 70
          notificationMessage = `${pct.toFixed(0)}% do orçamento de ${categoryName} utilizado.`
        }

        if (!threshold) return

        showNotification(notificationMessage, notificationType)

        if (user?.uid) {
          enqueueBudgetNotification(user.uid, {
            categoryId,
            categoryName: categoryName || 'Categoria',
            threshold,
            percentage: pct,
            spent,
            limit: budget.amount,
            monthKey,
          }).catch((error) => {
            console.error('[Meu Real] Fila de alerta por e-mail:', error)
          })
        }
      })
    },
    [budgets, showNotification, user?.uid],
  )

  // ── TRANSACTIONS ──
  const createTransaction = useCallback(
    async (data) => {
      if (!user?.uid) return
      const preparedData = ensureTransactionPaymentDefaults(data)
      try {
        const transactionId = E2E_MODE
          ? `e2e-transaction-${Date.now()}`
          : await addTransaction(user.uid, preparedData)

        if (E2E_MODE) {
          dispatch({
            type: 'E2E_ADD_TRANSACTION',
            payload: {
              ...preparedData,
              id: transactionId,
              createdAt: new Date().toISOString(),
            },
          })
        }

        const place = describeSavedPurchase(preparedData)
        showNotification(place ? `Compra salva! ${place}` : 'Transação adicionada!')
        checkBudgetAlert(preparedData, transactionId)
        return transactionId
      } catch (e) {
        showNotification('Erro ao adicionar transação.', 'error')
        throw e
      }
    },
    [user?.uid, showNotification, checkBudgetAlert],
  )

  const addTransactionBatch = useCallback(
    async (items) => {
      if (!user?.uid) return
      const preparedItems = items.map(ensureTransactionPaymentDefaults)
      try {
        const transactionIds = E2E_MODE
          ? preparedItems.map((_, index) => `e2e-batch-${Date.now()}-${index}`)
          : await fbAddBatch(user.uid, preparedItems)

        if (E2E_MODE) {
          dispatch({
            type: 'E2E_ADD_TRANSACTION_BATCH',
            payload: preparedItems.map((item, index) => ({
              ...item,
              id: transactionIds[index],
              createdAt: new Date().toISOString(),
            })),
          })
        }

        checkBudgetAlert(preparedItems, transactionIds)
        const firstPlace = describeSavedPurchase(preparedItems[0]).replace(
          'Está',
          'A primeira está',
        )
        showNotification(
          preparedItems[0]?.isInstallment
            ? `${preparedItems.length} parcelas criadas! ${firstPlace}`.trim()
            : `${preparedItems.length} entradas recorrentes criadas! ${firstPlace}`.trim(),
        )
        return transactionIds
      } catch (e) {
        showNotification('Erro ao criar transações.', 'error')
        throw e
      }
    },
    [user?.uid, showNotification, checkBudgetAlert],
  )

  const importTransactionBatch = useCallback(
    async (items) => {
      if (!user?.uid) return []
      if (!Array.isArray(items) || items.length === 0) return []
      if (items.length > 400) {
        throw new Error('A importação excede o limite seguro de 400 transações.')
      }

      const preparedItems = items.map(ensureTransactionPaymentDefaults)

      try {
        const transactionIds = E2E_MODE
          ? preparedItems.map((_, index) => `e2e-import-${Date.now()}-${index}`)
          : await fbAddBatch(user.uid, preparedItems)

        if (E2E_MODE) {
          dispatch({
            type: 'E2E_ADD_TRANSACTION_BATCH',
            payload: preparedItems.map((item, index) => ({
              ...item,
              id: transactionIds[index],
              createdAt: new Date().toISOString(),
            })),
          })
        }

        checkBudgetAlert(preparedItems, transactionIds)
        showNotification(
          `${preparedItems.length} ${preparedItems.length === 1 ? 'transação importada' : 'transações importadas'}!`,
        )
        return transactionIds
      } catch (error) {
        showNotification('Não foi possível concluir a importação.', 'error')
        throw error
      }
    },
    [user?.uid, showNotification, checkBudgetAlert],
  )

  const settle = useCallback(
    async (transaction, isPaid) => {
      const { id, settlementRevision: revision = 0 } = transaction
      const toStatus = isPaid ? 'paid' : 'pending'
      const intent = [user.uid, id, toStatus, revision].join()
      const { settlePayments } = await loadPaymentOperations()
      await settlePayments(user.uid, [
        { id, key: settlementIntents.current.get(intent), revision, toStatus },
      ])
      settlementIntents.current.clear(intent)
    },
    [user?.uid],
  )

  const editTransaction = useCallback(
    async (id, data) => {
      if (!user?.uid) return
      try {
        if (E2E_MODE) {
          dispatch({ type: 'E2E_UPDATE_TRANSACTION', payload: { id, data } })
        } else {
          // O pagamento segue o protocolo próprio; as regras recusam os dois juntos.
          const { paymentStatus, isPaid, paidAt: _paidAt, ...fields } = data
          const current = stateRef.current.transactions.find((item) => item.id === id)
          await updateTransaction(user.uid, id, fields)
          if (
            paymentStatus &&
            accountSettlementState(current) !== (isPaid ? 'confirmed' : 'pending')
          ) {
            try {
              await settle(current, isPaid)
            } catch (error) {
              checkBudgetAlert({ ...data, id }, id)
              showNotification(
                `Transação salva, mas o pagamento não mudou. ${error.userMessage || 'Tente pela lista.'}`,
                'warning',
              )
              return
            }
          }
        }
        checkBudgetAlert({ ...data, id }, id)
        showNotification(`Transação atualizada! ${describeSavedPurchase(data)}`.trim())
      } catch (e) {
        showNotification('Erro ao atualizar transação.', 'error')
        throw e
      }
    },
    [user?.uid, showNotification, checkBudgetAlert, settle],
  )

  const setTransactionPaymentStatus = useCallback(
    async (id, isPaid) => {
      if (!user?.uid) return
      try {
        const transaction = stateRef.current.transactions.find((item) => item.id === id)
        if (!transaction || (!canLinkAccount(transaction) && transaction.type !== 'expense'))
          throw new Error('Movimentação incompatível.')
        if (E2E_MODE) {
          dispatch({
            type: 'E2E_UPDATE_TRANSACTION',
            payload: { id, data: createPaymentStatusChange(isPaid) },
          })
        } else {
          await settle(transaction, isPaid)
        }
        showNotification(isPaid ? 'Realização confirmada.' : 'Movimentação marcada como pendente.')
      } catch (error) {
        showNotification(error.userMessage || PAYMENT_RETRY, 'error')
        throw error
      }
    },
    [user?.uid, showNotification, settle],
  )

  const commitPaymentStatusOperation = useCallback(
    async (operation) => {
      if (!user?.uid) {
        throw new Error('Usuário não autenticado.')
      }

      const changes = Array.isArray(operation?.changes) ? operation.changes : []

      if (!changes.length) return null

      try {
        if (E2E_MODE) {
          changes.forEach((change) => {
            dispatch({
              type: 'E2E_UPDATE_TRANSACTION',
              payload: {
                id: change.id,
                data: change.data,
              },
            })
          })
        } else {
          const { settlePayments } = await loadPaymentOperations()
          await settlePayments(user.uid, changes, operation.operationId)
        }

        showNotification(
          operation.kind === 'undo'
            ? 'Última ação de pagamentos desfeita.'
            : `${changes.length} ${changes.length === 1 ? 'pagamento atualizado' : 'pagamentos atualizados'}.`,
        )

        return operation
      } catch (error) {
        showNotification(error.userMessage || PAYMENT_RETRY, 'error')
        throw error
      }
    },
    [user?.uid, showNotification],
  )

  const removeTransaction = useCallback(
    async (id) => {
      if (!user?.uid) return
      try {
        if (E2E_MODE) {
          dispatch({ type: 'E2E_REMOVE_TRANSACTION', payload: id })
        } else {
          await deleteTransaction(user.uid, id)
          recoverReceiptChunks(user.uid)
        }
        showNotification('Transação removida.', 'info')
      } catch (e) {
        showNotification('Erro ao remover transação.', 'error')
        throw e
      }
    },
    [user?.uid, showNotification],
  )

  const removeTransactionBatch = useCallback(
    async (ids) => {
      if (!user?.uid) return
      try {
        await fbDeleteBatch(user.uid, ids)
        recoverReceiptChunks(user.uid)
        showNotification(ids.length > 1 ? 'Transações removidas.' : 'Transação removida.', 'info')
      } catch (e) {
        showNotification('Erro ao remover transações.', 'error')
        throw e
      }
    },
    [user?.uid, showNotification],
  )

  const applyTransactionSeriesOperation = useCallback(
    async (operation) => {
      if (!user?.uid) {
        throw new Error('Usuário não autenticado.')
      }

      try {
        if (E2E_MODE) {
          dispatch({ type: 'E2E_COMMIT_SERIES', operation })
        } else {
          await fbCommitSeries(user.uid, operation)
          if (operation?.deletes?.length) recoverReceiptChunks(user.uid)
        }

        const affected = operation?.summary?.affectedCount || 0
        const message =
          operation?.action === 'delete'
            ? `${affected} registro${affected === 1 ? '' : 's'} removido${affected === 1 ? '' : 's'} da série.`
            : `${affected} registro${affected === 1 ? '' : 's'} atualizado${affected === 1 ? '' : 's'} na série.`

        showNotification(message, operation?.action === 'delete' ? 'info' : 'success')
        return operation?.summary
      } catch (error) {
        showNotification(
          'Não foi possível atualizar a série. Nenhum registro foi alterado parcialmente.',
          'error',
        )
        throw error
      }
    },
    [user?.uid, showNotification],
  )

  const reconcileLegacyCard = useCallback(
    async (txId, card, expectedMonth) => {
      if (!user?.uid || !card?.id || !expectedMonth) {
        throw new Error('Confira a compra, o cartão e a competência.')
      }

      try {
        if (E2E_MODE) {
          const transaction = stateRef.current.transactions.find((item) => item.id === txId)
          const { previewCardReconciliation } = await import('../domain/cardReconciliation')
          const changes = previewCardReconciliation(transaction, card)
          if (changes.invoiceMonth !== expectedMonth) {
            throw new Error('A competência mudou. Confira novamente.')
          }
          const previous = {}
          const absent = []
          Object.keys(changes).forEach((key) => {
            if (Object.hasOwn(transaction, key)) previous[key] = transaction[key]
            else absent.push(key)
          })
          dispatch({
            type: 'E2E_UPDATE_TRANSACTION',
            payload: {
              id: txId,
              data: {
                ...changes,
                cardReconciliation: {
                  version: 1,
                  cardId: card.id,
                  previous,
                  absent,
                  applied: changes,
                },
              },
            },
          })
        } else {
          const { confirmCardReconciliation } = await import('../services/cardReconciliation')
          await confirmCardReconciliation(user.uid, txId, card.id, expectedMonth)
        }
        showNotification('Compra vinculada ao cartão com sucesso.')
      } catch (error) {
        showNotification(error.message || 'Não foi possível vincular a compra.', 'error')
        throw error
      }
    },
    [showNotification, user?.uid],
  )

  const reconcileLegacyCardBatch = useCallback(
    async (selections, card) => {
      if (!user?.uid || !card?.id || !Array.isArray(selections) || !selections.length) {
        throw new Error('Selecione as compras e o cartão antes de confirmar.')
      }
      if (E2E_MODE) {
        for (const selection of selections) {
          await reconcileLegacyCard(selection.txId, card, selection.invoiceMonth)
        }
        return { count: selections.length }
      }
      const { confirmCardReconciliationBatch } = await import('../services/cardReconciliation')
      const result = await confirmCardReconciliationBatch(user.uid, selections, card.id)
      showNotification(`${result.count} compras vinculadas ao cartão.`)
      return result
    },
    [reconcileLegacyCard, showNotification, user?.uid],
  )

  const undoLegacyCard = useCallback(
    async (txId) => {
      if (!user?.uid) throw new Error('Usuário não autenticado.')
      try {
        if (E2E_MODE) {
          const transaction = stateRef.current.transactions.find((item) => item.id === txId)
          const metadata = transaction?.cardReconciliation
          if (
            !metadata ||
            Object.keys(metadata.applied || {}).some(
              (key) => transaction[key] !== metadata.applied[key],
            )
          ) {
            throw new Error('Esta conciliação não pode ser desfeita.')
          }
          const restored = { ...transaction, ...metadata.previous }
          metadata.absent.forEach((key) => delete restored[key])
          delete restored.cardReconciliation
          dispatch({ type: 'E2E_REPLACE_TRANSACTION', payload: restored })
        } else {
          const { undoCardReconciliation } = await import('../services/cardReconciliation')
          await undoCardReconciliation(user.uid, txId)
        }
        showNotification('Vínculo desfeito; compra original preservada.', 'info')
      } catch (error) {
        showNotification(error.message || 'Não foi possível desfazer o vínculo.', 'error')
        throw error
      }
    },
    [showNotification, user?.uid],
  )

  // ── CÁLCULOS DERIVADOS ──
  const getMonthTransactions = useCallback(
    (year, month) => transactionsForMonth(stateRef.current.transactions, year, month),
    [],
  )

  const getSummary = useCallback(
    (year, month) => {
      return summarizeTransactions(getMonthTransactions(year, month))
    },
    [getMonthTransactions],
  )

  const getCategoryTotals = useCallback(
    (year, month) => {
      const totals = {}
      getMonthTransactions(year, month)
        .filter((t) => t.type === 'expense' && !t.isSavings)
        .forEach((t) => {
          if (!totals[t.categoryId])
            totals[t.categoryId] = {
              categoryId: t.categoryId,
              categoryName: t.categoryName,
              categoryColor: t.categoryColor,
              categoryIcon: t.categoryIcon,
              total: 0,
              count: 0,
            }
          totals[t.categoryId].total += t.amount
          totals[t.categoryId].count++
        })
      return Object.values(totals).sort((a, b) => b.total - a.total)
    },
    [getMonthTransactions],
  )

  const getSpendingForecast = useCallback(() => {
    const now = new Date()
    const months = []
    for (let i = 1; i <= 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const { expenses } = getSummary(d.getFullYear(), d.getMonth())
      if (expenses > 0) months.push(expenses)
    }
    return months.length ? months.reduce((sum, value) => sum + value, 0) / months.length : 0
  }, [getSummary])

  const getTotalBalance = useCallback(
    () => calculateCurrentBalance(stateRef.current.transactions),
    [],
  )

  const filterTransactions = useCallback(
    ({ year, month, categoryId, paymentMethod, type } = {}) =>
      stateRef.current.transactions.filter((transaction) => {
        const activityDate = getFinancialActivityDate(transaction)
        if (!activityDate) return false
        const date = new Date(activityDate + 'T00:00:00')
        if (year && date.getFullYear() !== year) return false
        if (month !== undefined && date.getMonth() !== month) return false
        if (categoryId && transaction.categoryId !== categoryId) return false
        if (paymentMethod && transaction.paymentMethod !== paymentMethod) return false
        if (type && transaction.type !== type) return false
        return true
      }),
    [],
  )

  return (
    <TransactionsContext.Provider
      value={{
        transactions: E2E_MODE || state.uid === user?.uid ? state.transactions : [],
        loading: state.loading.transactions || (!E2E_MODE && state.uid !== user?.uid),
        createTransaction,
        editTransaction,
        reconcileLegacyCard,
        reconcileLegacyCardBatch,
        undoLegacyCard,
        setTransactionPaymentStatus,
        commitPaymentStatusOperation,
        removeTransaction,
        removeTransactionBatch,
        addTransactionBatch,
        importTransactionBatch,
        applyTransactionSeriesOperation,
        getMonthTransactions,
        getSummary,
        getCategoryTotals,
        getSpendingForecast,
        getTotalBalance,
        filterTransactions,
      }}
    >
      {children}
    </TransactionsContext.Provider>
  )
}
