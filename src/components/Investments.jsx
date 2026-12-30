import React, { useCallback, useEffect, useState } from 'react'
import { Clock, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { localTodayIso } from '../domain/investmentDates'
import {
  INVESTMENT_KINDS,
  investmentAlerts,
  investmentReturn,
  sortInvestments,
  summarizeInvestments,
} from '../domain/investments'
import { formatTransactionIsoDate } from '../domain/transactionDates'
import { E2E_MODE } from '../e2e/runtime'
import {
  addInvestment,
  deleteInvestment,
  getInvestments,
  updateInvestment,
} from '../repositories/appRepository'
import { formatCurrency } from '../utils'
import { InvestmentForm, InvestmentMovementForm } from './InvestmentForms'
import PageHeader from './PageHeader'
import { Button, Card, Modal } from './ui'
import Working from './Working'

const money = (cents) => formatCurrency(cents / 100)

// Sinal e texto acompanham a cor: ganho e perda não dependem só dela.
function Return({ value, className = '' }) {
  const { gainCents, percent } = investmentReturn(value)
  const sign = gainCents > 0 ? '+' : gainCents < 0 ? '−' : ''
  const tone =
    gainCents > 0
      ? 'text-[--success-text]'
      : gainCents < 0
        ? 'text-[--danger-text]'
        : 'text-[--text-secondary]'
  return (
    <p className={`font-bold tabular-nums ${tone} ${className}`}>
      {sign}
      {money(Math.abs(gainCents))}
      {percent !== null &&
        ` (${sign}${Math.abs(percent).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%)`}
    </p>
  )
}

function InvestmentCard({ investment, today, onAction }) {
  const { name, institution, kind, currentCents, investedCents } = investment
  const alerts = investmentAlerts(investment, today)
  return (
    <Card>
      <article aria-label={`Investimento ${name}`} className="min-w-0 space-y-3">
        <div className="min-w-0 break-words">
          <h3 className="font-bold text-[--text-primary]">{name}</h3>
          <p className="text-xs text-[--text-secondary]">
            {INVESTMENT_KINDS[kind] || INVESTMENT_KINDS.other}
            {institution && ` · ${institution}`}
          </p>
        </div>
        <div>
          <p className="text-xl font-black tabular-nums text-[--text-primary]">
            {money(currentCents)}
          </p>
          <Return value={investment} className="text-sm" />
          <p className="mt-1 text-xs text-[--text-secondary]">
            Aplicado: {money(investedCents)} · valor de{' '}
            {formatTransactionIsoDate(investment.valuedAt)}
            {investment.maturityDate &&
              ` · vence em ${formatTransactionIsoDate(investment.maturityDate)}`}
          </p>
        </div>
        {alerts.map(({ id, tone, text }) => (
          <p
            key={id}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
              tone === 'warning'
                ? 'bg-[--warning-bg] text-[--warning-text]'
                : 'bg-[--bg-subtle] text-[--text-secondary]'
            }`}
          >
            <Clock size={14} className="shrink-0" aria-hidden="true" />
            {text}
          </p>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => onAction('move', investment)}
            aria-label={`Movimentar ${name}`}
          >
            Movimentar
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onAction('edit', investment)}
            aria-label={`Editar ${name}`}
          >
            Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 size={15} aria-hidden="true" />}
            onClick={() => onAction('delete', investment)}
            aria-label={`Excluir ${name}`}
          >
            Excluir
          </Button>
        </div>
      </article>
    </Card>
  )
}

function DeleteDialog({ investment, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch {
      setError('Não foi possível excluir. Confira a conexão e tente novamente.')
      setBusy(false)
    }
  }

  return (
    <Modal
      isOpen
      title="Excluir investimento"
      onClose={() => !busy && onClose()}
      closeOnBackdrop={!busy}
      closeOnEscape={!busy}
    >
      <div className="space-y-4">
        <p>
          Excluir {investment.name}? O registro sai do app e não pode ser recuperado. Nada muda na
          instituição.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" loading={busy} onClick={confirm}>
            Excluir
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Investments() {
  const { user } = useAuth()
  const uid = user?.uid
  const [investments, setInvestments] = useState(E2E_MODE ? [] : null)
  const [failed, setFailed] = useState(false)
  const [action, setAction] = useState(null)
  const today = localTodayIso()

  const load = useCallback(() => {
    if (E2E_MODE || !uid) return undefined
    let active = true
    setFailed(false)
    getInvestments(uid)
      .then((rows) => active && setInvestments(rows))
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [uid])

  useEffect(load, [load])

  const create = async (fields) => {
    const created = E2E_MODE
      ? { ...fields, id: crypto.randomUUID(), revision: 0 }
      : await addInvestment(uid, fields)
    setInvestments((current) => [...current, created])
  }

  const update = async ({ id, revision }, changes) => {
    const saved = E2E_MODE ? changes : await updateInvestment(uid, id, revision, changes)
    setInvestments((current) =>
      current.map((item) => (item.id === id ? { ...item, ...saved } : item)),
    )
  }

  const remove = async ({ id }) => {
    if (!E2E_MODE) await deleteInvestment(uid, id)
    setInvestments((current) => current.filter((item) => item.id !== id))
  }

  const ready = investments && !failed
  const summary = summarizeInvestments(investments || [])
  const close = () => {
    setAction(null)
    // Ao fechar após um conflito, a lista precisa trazer os valores do outro aparelho.
    if (action?.type !== 'create') load()
  }
  const { type, investment } = action || {}

  return (
    <div className="investments-premium space-y-5">
      <PageHeader title="Investimentos" subtitle="Acompanhe quanto aplicou e quanto vale hoje." />
      <Button
        className="w-full sm:w-auto"
        disabled={!ready}
        onClick={() => setAction({ type: 'create' })}
        icon={<Plus size={16} aria-hidden="true" />}
      >
        Novo investimento
      </Button>

      {failed ? (
        <Card>
          <div className="space-y-3">
            <p role="alert">Não foi possível carregar os investimentos.</p>
            <Button variant="secondary" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        </Card>
      ) : !investments ? (
        <Working label="Buscando os seus investimentos" />
      ) : investments.length === 0 ? (
        <Card>
          <p className="font-bold text-[--text-primary]">Nenhum investimento cadastrado</p>
          <p className="mt-1 text-sm text-[--text-secondary]">
            Adicione o primeiro com o valor aplicado e o valor que aparece hoje na instituição.
          </p>
        </Card>
      ) : (
        <>
          <Card variant="elevated">
            <section aria-label="Resumo dos investimentos">
              <p className="text-xs font-semibold text-[--text-secondary]">Valor atual total</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-[--text-primary]">
                {money(summary.currentCents)}
              </p>
              <Return value={summary} className="text-sm" />
              <p className="mt-1 text-xs text-[--text-secondary]">
                Aplicado: {money(summary.investedCents)} · {summary.count}{' '}
                {summary.count === 1 ? 'investimento' : 'investimentos'}
              </p>
            </section>
          </Card>
          <section
            aria-label="Lista de investimentos"
            className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3"
          >
            {sortInvestments(investments).map((item) => (
              <InvestmentCard
                key={item.id}
                investment={item}
                today={today}
                onAction={(next, target) => setAction({ type: next, investment: target })}
              />
            ))}
          </section>
        </>
      )}

      <p className="text-xs leading-relaxed text-[--text-secondary]">
        Os valores são informados por você; o app não consulta a instituição. A rentabilidade é
        simples: compara o valor atual com o aplicado, sem descontar impostos nem taxas. Aportes e
        resgates registrados aqui não criam lançamentos em Transações.
      </p>

      {type === 'create' && <InvestmentForm onSave={create} onClose={close} />}
      {type === 'edit' && (
        <InvestmentForm
          investment={investment}
          onSave={(fields) => update(investment, fields)}
          onClose={close}
        />
      )}
      {type === 'move' && (
        <InvestmentMovementForm
          investment={investment}
          onSave={(changes) => update(investment, changes)}
          onClose={close}
        />
      )}
      {type === 'delete' && (
        <DeleteDialog
          investment={investment}
          onConfirm={() => remove(investment)}
          onClose={close}
        />
      )}
    </div>
  )
}
