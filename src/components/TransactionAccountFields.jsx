import React from 'react'
import { useAccounts } from '../contexts/AccountsContext'
import { accountSettlementState } from '../domain/accountTransactions'

const SETTLEMENT_LABELS = {
  unknown: 'Não confirmado',
  confirmed: 'Confirmado',
  pending: 'Pendente',
  partial: 'Parcial',
  cancelled: 'Cancelado',
}

export default function TransactionAccountFields({
  transaction,
  eligible,
  series,
  isSavings,
  isExpense,
  isWithdrawal,
  accountId,
  onAccountChange,
  settlement,
  onSettlementChange,
}) {
  const accountContext = useAccounts()
  const accounts = accountContext?.accounts || []
  const originalAccount = accounts.find((a) => a.id === transaction?.accountId)

  return (
    <section className="space-y-2">
      <label
        htmlFor="transaction-account"
        className="block text-sm font-medium text-[--text-secondary]"
      >
        Conta vinculada (opcional)
      </label>
      <select
        id="transaction-account"
        className="min-h-11 w-full rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
        value={accountId}
        onChange={(e) => onAccountChange(e.target.value)}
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
          <label
            htmlFor="transaction-settlement"
            className="block text-sm font-medium text-[--text-secondary]"
          >
            {isSavings ? 'Já foi feito?' : isExpense ? 'Já foi pago?' : 'Já foi recebido?'}
          </label>
          <select
            id="transaction-settlement"
            className="min-h-11 w-full rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
            value={settlement}
            onChange={(e) => onSettlementChange(e.target.value)}
          >
            <option value="unchanged">
              {transaction
                ? `Manter estado: ${SETTLEMENT_LABELS[accountSettlementState(transaction)]}`
                : 'Não confirmar agora'}
            </option>
            <option value="confirmed">
              {isSavings
                ? isWithdrawal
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
      {series && <p className="text-xs">Confirme cada ocorrência individualmente após salvar.</p>}
    </section>
  )
}
