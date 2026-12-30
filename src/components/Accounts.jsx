import React, { useRef, useState } from 'react'
import { Archive, Banknote, Circle, Landmark, Plus, TrendingUp, Wallet } from 'lucide-react'
import { useAccounts } from '../contexts/AccountsContext'
import { useTransactions } from '../contexts/AppContext'
import { registeredAccountSummary } from '../domain/accountTransactions'
import { ACCOUNT_TYPES, formatAccountBalance } from '../domain/accounts'
import { Button, Card, Modal } from './ui'
import Working from './Working'
import AccountForm from './AccountForm'
import PageHeader from './PageHeader'

const icons = {
  landmark: Landmark,
  'chart-no-axes-combined': TrendingUp,
  wallet: Wallet,
  banknote: Banknote,
  circle: Circle,
}

function AccountRow({ account, onEdit, onArchive }) {
  const { transactions, loading } = useTransactions()
  const summary = loading ? null : registeredAccountSummary(account, transactions)
  const Icon = icons[account.icon] || Circle
  return (
    <Card>
      <article aria-label={`Conta ${account.name}`} className="space-y-3 min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <Icon
            aria-hidden="true"
            size={22}
            className="shrink-0"
            style={{ color: account.color }}
          />
          <div className="min-w-0 flex-1 break-words">
            <h3 className="font-bold text-[--text-primary]">{account.name}</h3>
            <p className="text-sm text-[--text-secondary]">
              {ACCOUNT_TYPES[account.type]}
              {account.institution ? ` · ${account.institution}` : ''}
            </p>
          </div>
        </div>
        <div>
          <p className="text-xs text-[--text-secondary]">Saldo inicial declarado</p>
          <p className="font-bold tabular-nums break-words text-[--text-primary]">
            {formatAccountBalance(account.initialBalanceCents)}
          </p>
        </div>
        <div>
          <p>Saldo registrado</p>
          <p className="font-bold tabular-nums break-words">
            {summary ? formatAccountBalance(summary.balance) : 'Indisponível'}
          </p>
          {summary && (
            <p className="text-xs text-[--text-secondary]">
              Não confirmadas: {summary.unknownCount} · Pendentes: {summary.pendingCount} ·
              Parciais: {summary.partialCount}. Não incluídas no saldo.
            </p>
          )}
        </div>
        {account.archived ? (
          <p className="text-sm text-[--text-secondary]">Arquivada · mantida no histórico</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => onEdit(account)}
              aria-label={`Editar ${account.name}`}
            >
              Editar
            </Button>
            <Button
              variant="ghost"
              onClick={() => onArchive(account)}
              aria-label={`Arquivar ${account.name}`}
              icon={<Archive size={16} aria-hidden="true" />}
            >
              Arquivar
            </Button>
          </div>
        )}
      </article>
    </Card>
  )
}

function AccountsPage() {
  const { accounts, loading, error, retry, create, edit, archive } = useAccounts()
  const [form, setForm] = useState(null)
  const [toArchive, setToArchive] = useState(null)
  const [busy, setBusy] = useState(false)
  const [archiveError, setArchiveError] = useState('')
  const lock = useRef(false)
  const active = accounts.filter((account) => !account.archived)
  const archived = accounts.filter((account) => account.archived)

  async function confirmArchive() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setArchiveError('')
    try {
      await archive(toArchive.id)
      setToArchive(null)
    } catch {
      setArchiveError('Não foi possível arquivar. Verifique a conexão e atualize a lista.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contas"
        subtitle="Organize bancos, corretoras, carteiras e dinheiro."
        actions={
          <Button
            size="sm"
            disabled={loading || Boolean(error)}
            onClick={() => setForm({ account: null })}
            icon={<Plus size={16} aria-hidden="true" />}
          >
            Nova conta
          </Button>
        }
      />
      <Card>
        <p className="text-sm text-[--text-secondary]">
          O saldo registrado considera somente o saldo inicial declarado e movimentos efetivamente
          vinculados e confirmados. Não é uma consulta bancária em tempo real. Movimentos antigos
          sem vínculo não são incluídos.
        </p>
      </Card>
      {loading ? (
        <Working label="Buscando as suas contas" />
      ) : error ? (
        <Card>
          <p role="alert">{error}</p>
          <Button variant="secondary" onClick={retry}>
            Tentar novamente
          </Button>
        </Card>
      ) : (
        <>
          <section aria-label="Contas ativas" className="space-y-3">
            <h2 className="text-lg font-bold text-[--text-primary]">Ativas ({active.length})</h2>
            {active.length === 0 ? (
              <Card>
                <p className="text-[--text-primary]">
                  Nenhuma conta ativa. Cadastre sua primeira conta.
                </p>
              </Card>
            ) : (
              <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {active.map((account) => (
                  <AccountRow
                    key={account.id}
                    account={account}
                    onEdit={(item) => setForm({ account: item })}
                    onArchive={(item) => {
                      setArchiveError('')
                      setToArchive(item)
                    }}
                  />
                ))}
              </div>
            )}
          </section>
          <section aria-label="Contas arquivadas" className="space-y-3">
            <h2 className="text-lg font-bold text-[--text-primary]">
              Arquivadas ({archived.length})
            </h2>
            {archived.length === 0 ? (
              <p className="text-sm text-[--text-secondary]">Nenhuma conta arquivada.</p>
            ) : (
              <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {archived.map((account) => (
                  <AccountRow key={account.id} account={account} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {form && (
        <AccountForm
          account={form.account}
          onClose={() => setForm(null)}
          onSave={(fields) => (form.account ? edit(form.account.id, fields) : create(fields))}
        />
      )}
      {toArchive && (
        <Modal
          isOpen
          title="Arquivar conta"
          onClose={() => {
            if (!lock.current) setToArchive(null)
          }}
          closeOnBackdrop={!busy}
          closeOnEscape={!busy}
        >
          <div className="space-y-4">
            <p>
              Arquivar {toArchive.name}? A conta será preservada no histórico, sem excluir dados. A
              reativação não está disponível nesta etapa.
            </p>
            {archiveError && <p role="alert">{archiveError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => setToArchive(null)}>
                Cancelar
              </Button>
              <Button loading={busy} onClick={confirmArchive}>
                Confirmar arquivamento
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default function Accounts() {
  return <AccountsPage />
}
