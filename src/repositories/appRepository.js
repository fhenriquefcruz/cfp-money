export {
  onTransactionsChange,
  getCategories,
  getGoals,
  getBudgets,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  onInvoiceEventsChange,
  addInvoiceEvent,
  addTransactionBatch,
  deleteTransactionBatch,
  commitTransactionSeriesOperation,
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
  getMoneySettings,
  onMoneySettingsChange,
  updateMoneySettings,
} from '../services/firebase'

// Carregado só ao confirmar, desfazer ou estornar, fora do JavaScript inicial.
export const loadPaymentOperations = () => import('../services/paymentOperations')

export {
  getInvestments,
  addInvestment,
  updateInvestment,
  deleteInvestment,
} from '../services/investments'
export { getAccounts, addAccount, updateAccount, archiveAccount } from '../services/accounts'
