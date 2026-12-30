// src/components/Goals.jsx
import React, { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Pencil,
  Trash2,
  Home,
  Car,
  Plane,
  GraduationCap,
  Briefcase,
  Landmark,
  Target,
  Gem,
  Palette,
  Flame,
  Zap,
  Star,
  PartyPopper,
  Coins,
  TrendingUp,
  Clock3,
  CheckCircle2,
} from 'lucide-react'
import { useGoals, useTransactions } from '../contexts/AppContext'
import { Card, Button, Input, Modal, ProgressBar, EmptyState } from './ui'
import { formatCurrency, formatDate } from '../utils'
import InfoTooltip from './InfoTooltip'
import { buildGoalPlan, buildGoalsOverview } from '../domain/goalPlanning'
import { getGoalEffectiveCurrent } from '../domain/savings'
import { localTodayIso } from '../domain/investmentDates'
import { readMoney, writeMoney } from '../domain/tolerantInput'
import { useFieldCheck } from '../hooks/useFieldCheck'
import MoneyInput from './MoneyInput'

const positiveMoney = (value) =>
  readMoney(value) > 0 ? '' : 'Escreva um valor maior que zero, como 500 ou 1.234,56.'

const GOAL_ICONS = [
  { value: '🏠', label: 'Casa', Icon: Home },
  { value: '🚗', label: 'Carro', Icon: Car },
  { value: '✈️', label: 'Viagem', Icon: Plane },
  { value: '🎓', label: 'Estudos', Icon: GraduationCap },
  { value: '💼', label: 'Trabalho', Icon: Briefcase },
  { value: '🏦', label: 'Banco', Icon: Landmark },
  { value: '🎯', label: 'Alvo', Icon: Target },
  { value: '💎', label: 'Conquista', Icon: Gem },
  { value: '🌈', label: 'Sonho', Icon: Palette },
  { value: '🔥', label: 'Prioridade', Icon: Flame },
  { value: '⚡', label: 'Energia', Icon: Zap },
  { value: '🌟', label: 'Destaque', Icon: Star },
  { value: '🎉', label: 'Celebração', Icon: PartyPopper },
  { value: '💰', label: 'Dinheiro', Icon: Coins },
  { value: '📈', label: 'Crescimento', Icon: TrendingUp },
]

export function GoalIcon({ value, size = 20 }) {
  const Icon = GOAL_ICONS.find((item) => item.value === value)?.Icon || Target
  return <Icon size={size} aria-hidden="true" strokeWidth={1.8} />
}

function GoalCard({ goal, transactions, onEdit, onDelete, onContribute }) {
  const effectiveCurrent = getGoalEffectiveCurrent(goal, transactions)
  const plan = buildGoalPlan({ ...goal, currentAmount: effectiveCurrent })
  const isUrgent =
    plan.daysLeft !== null && plan.daysLeft >= 0 && plan.daysLeft <= 30 && !plan.completed

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
    >
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-[--brand-100] text-[--text-brand]">
              <GoalIcon value={goal.emoji} />
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-[--text-primary]">{goal.name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[--text-tertiary]">
                <span>Meta: {formatCurrency(plan.target)}</span>
                {goal.deadline && (
                  <>
                    <span>·</span>
                    <span>Até {formatDate(goal.deadline)}</span>
                  </>
                )}
                {plan.completed && (
                  <span className="font-medium text-[--success-text]">✓ Concluída</span>
                )}
                {plan.overdue && (
                  <span className="flex items-center gap-1 font-medium text-[--danger-text]">
                    <span aria-hidden="true">!</span> Prazo vencido
                  </span>
                )}
                {isUrgent && (
                  <span className="flex items-center gap-1 font-medium text-[--warning-text]">
                    <span aria-hidden="true">!</span> Prazo próximo
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(goal)}
              aria-label={`Editar meta ${goal.name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[--text-tertiary] transition-colors hover:bg-[--bg-hover] hover:text-[--text-primary]"
              title="Editar meta"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(goal)}
              aria-label={`Excluir meta ${goal.name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[--text-tertiary] transition-colors hover:bg-[--danger-bg] hover:text-[--danger-text]"
              title="Excluir meta"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs">
            <span className="text-[--text-secondary]">Progresso</span>
            <span className="font-semibold text-[--text-primary]">{plan.progress.toFixed(0)}%</span>
          </div>
          <ProgressBar value={plan.current} max={plan.target} animated />
          <div className="mt-1 flex justify-between text-xs text-[--text-tertiary]">
            <span>{formatCurrency(plan.current)}</span>
            <span>{formatCurrency(plan.target)}</span>
          </div>
        </div>

        {!plan.completed && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[--border-subtle] bg-[--bg-subtle] p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[--text-tertiary]">
                Falta alcançar
              </p>
              <p className="mt-1 text-sm font-black text-[--text-primary]">
                {formatCurrency(plan.remaining)}
              </p>
            </div>
            <div className="rounded-xl border border-[--border-subtle] bg-[--bg-subtle] p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[--text-tertiary]">
                {plan.suggestedMonthlyContribution ? 'Ritmo sugerido' : 'Prazo'}
              </p>
              <p className="mt-1 text-sm font-black text-[--text-primary]">
                {plan.suggestedMonthlyContribution
                  ? `${formatCurrency(plan.suggestedMonthlyContribution)}/mês`
                  : plan.daysLeft === null
                    ? 'Sem prazo'
                    : plan.overdue
                      ? 'Vencido'
                      : `${plan.daysLeft} dias`}
              </p>
            </div>
          </div>
        )}

        {plan.suggestedMonthlyContribution && !plan.completed && (
          <p className="mt-2 text-xs leading-relaxed text-[--text-tertiary]">
            Para chegar ao valor alvo até o prazo, seria necessário aportar aproximadamente{' '}
            <strong className="text-[--text-secondary]">
              {formatCurrency(plan.suggestedMonthlyContribution)} por mês
            </strong>
            .
          </p>
        )}

        {plan.completed && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[--success-border] bg-[--success-bg] p-2 text-xs text-[--success-text]">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>Meta concluída!</span>
          </div>
        )}

        {!plan.completed && (
          <Button
            variant="secondary"
            size="sm"
            className="mt-4 w-full"
            icon={<span aria-hidden="true">↗</span>}
            onClick={() => onContribute(goal)}
          >
            Registrar aporte
          </Button>
        )}
      </Card>
    </motion.div>
  )
}

export default function Goals() {
  const { goals, createGoal, editGoal, removeGoal } = useGoals()
  const { transactions, createTransaction } = useTransactions()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    name: '',
    targetAmount: '',
    currentAmount: '',
    deadline: '',
    emoji: '🎯',
  })
  const [loading, setLoading] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [contributing, setContributing] = useState(null)
  const [contributionAmount, setContributionAmount] = useState('')
  const [contributionDestination, setContributionDestination] = useState('')
  const [contributionInstitution, setContributionInstitution] = useState('')
  const [contributionError, setContributionError] = useState('')
  const [contributionLoading, setContributionLoading] = useState(false)
  const [deleteCandidate, setDeleteCandidate] = useState(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const check = useFieldCheck(form, {
    name: (value) => (value.trim() ? '' : 'Dê um nome à meta.'),
    targetAmount: positiveMoney,
    currentAmount: (value) =>
      !value.trim() || (readMoney(value) >= 0 && readMoney(value) !== null)
        ? ''
        : 'Escreva um valor em reais, como 2.000,00.',
  })
  const contributionCheck = useFieldCheck(
    { amount: contributionAmount, destination: contributionDestination },
    {
      amount: positiveMoney,
      destination: (value) => (value.trim() ? '' : 'Diga onde o dinheiro ficará.'),
    },
  )

  const effectiveGoals = useMemo(
    () =>
      goals.map((goal) => ({
        ...goal,
        currentAmount: getGoalEffectiveCurrent(goal, transactions),
      })),
    [goals, transactions],
  )
  const overview = useMemo(() => buildGoalsOverview(effectiveGoals), [effectiveGoals])

  const handleOpen = (goal = null) => {
    if (goal) {
      setEditing(goal)
      setForm({
        name: goal.name,
        targetAmount: writeMoney(Math.round(Number(goal.targetAmount || 0) * 100)),
        currentAmount: goal.currentAmount
          ? writeMoney(Math.round(Number(goal.currentAmount) * 100))
          : '',
        deadline: goal.deadline || '',
        emoji: goal.emoji || '🎯',
        hasSavings: Boolean(goal.currentAmount),
      })
    } else {
      setEditing(null)
      setForm({
        name: '',
        targetAmount: '',
        currentAmount: '',
        deadline: '',
        emoji: '🎯',
      })
    }
    check.reset()
    setSaveError('')
    setModalOpen(true)
  }

  const handleClose = () => {
    setModalOpen(false)
    setEditing(null)
  }

  const handleSave = async () => {
    if (!check.checkAll()) return
    setLoading(true)
    setSaveError('')
    try {
      const data = {
        name: form.name.trim(),
        targetAmount: readMoney(form.targetAmount) / 100,
        currentAmount: (readMoney(form.currentAmount) || 0) / 100,
        deadline: form.deadline || null,
        emoji: form.emoji || '🎯',
      }
      if (editing) {
        await editGoal(editing.id, data)
      } else {
        await createGoal(data)
      }
      handleClose()
    } catch {
      setSaveError('Não foi possível salvar a meta. Confira a conexão e tente de novo.')
    } finally {
      setLoading(false)
    }
  }

  const handleContribute = (goal) => {
    const lastLinkedMovement = [...transactions]
      .filter((transaction) => transaction.isSavings && transaction.goalId === goal.id)
      .sort((first, second) => String(second.date || '').localeCompare(String(first.date || '')))[0]

    contributionCheck.reset()
    setContributionError('')
    setContributing(goal)
    setContributionAmount('')
    setContributionDestination(lastLinkedMovement?.savingsDestination || goal.name)
    setContributionInstitution(lastLinkedMovement?.savingsInstitution || '')
  }

  const handleContributionSave = async () => {
    if (!contributing || !contributionCheck.checkAll()) return
    const value = readMoney(contributionAmount) / 100

    setContributionLoading(true)
    setContributionError('')
    try {
      await createTransaction({
        type: 'income',
        isSavings: true,
        savingsMovement: 'deposit',
        savingsDestination: contributionDestination.trim(),
        savingsInstitution: contributionInstitution.trim(),
        goalId: contributing.id,
        amount: value,
        description: `Aporte para ${contributing.name}`,
        categoryId: '_savings',
        categoryName: 'Poupança',
        categoryColor: '#c49d6b',
        categoryIcon: 'wallet',
        paymentMethod: 'pix',
        date: localTodayIso(),
        dueDate: '',
        notes: '',
        isRecurring: false,
      })
      setContributing(null)
      setContributionAmount('')
      setContributionDestination('')
      setContributionInstitution('')
    } catch {
      setContributionError(
        'Não foi possível registrar o aporte. Confira a conexão e tente de novo.',
      )
    } finally {
      setContributionLoading(false)
    }
  }

  const handleDelete = (goal) => {
    setDeleteCandidate(goal)
  }

  const confirmDelete = async () => {
    if (!deleteCandidate) return

    setDeleteLoading(true)
    try {
      await removeGoal(deleteCandidate.id)
      setDeleteCandidate(null)
    } finally {
      setDeleteLoading(false)
    }
  }

  // Ordenar: não concluídas primeiro, depois por prazo
  const sortedGoals = [...goals].sort((a, b) => {
    const aDone = getGoalEffectiveCurrent(a, transactions) >= a.targetAmount
    const bDone = getGoalEffectiveCurrent(b, transactions) >= b.targetAmount
    if (aDone && !bDone) return 1
    if (!aDone && bDone) return -1
    if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline)
    if (a.deadline) return -1
    if (b.deadline) return 1
    return 0
  })

  const hasGoals = goals.length > 0

  return (
    <div
      data-tour="goals"
      className="operational-page goals-premium mx-auto min-w-0 max-w-[1600px] space-y-5 pb-24 lg:pb-6"
    >
      <div className="operational-page__header flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-[--text-primary]">Metas</h1>
            <InfoTooltip text="Defina objetivos financeiros e acompanhe seu progresso. Aportes podem ser feitos a qualquer momento." />
          </div>
          <p className="text-sm text-[--text-tertiary]">
            {goals.length} {goals.length === 1 ? 'meta definida' : 'metas definidas'}
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<span aria-hidden="true">+</span>}
          onClick={() => handleOpen()}
        >
          Nova meta
        </Button>
      </div>

      {hasGoals && (
        <div className="operational-summary-grid grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: 'Metas ativas',
              value: String(overview.active),
              helper: `${overview.completed} concluída${overview.completed === 1 ? '' : 's'}`,
            },
            {
              label: 'Já acumulado',
              value: formatCurrency(overview.totalCurrent),
              helper: 'Somando todas as metas',
            },
            {
              label: 'Falta alcançar',
              value: formatCurrency(overview.totalRemaining),
              helper: 'Valor restante das metas ativas',
            },
            {
              label: 'Prazos vencidos',
              value: String(overview.overdue),
              helper: overview.overdue > 0 ? 'Metas que pedem revisão' : 'Nenhuma meta atrasada',
            },
          ].map((item) => (
            <Card key={item.label} className="py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[--text-tertiary]">
                {item.label}
              </p>
              <p className="mt-1 text-lg font-black text-[--text-primary]">{item.value}</p>
              <p className="mt-1 text-xs text-[--text-tertiary]">{item.helper}</p>
            </Card>
          ))}
        </div>
      )}

      {!hasGoals ? (
        <EmptyState
          icon="◎"
          title="Nenhuma meta definida"
          description="Crie uma meta financeira, como uma viagem, um carro ou a reserva de emergência."
          action={
            <Button
              variant="primary"
              icon={<span aria-hidden="true">+</span>}
              onClick={() => handleOpen()}
            >
              Criar primeira meta
            </Button>
          }
        />
      ) : (
        <div
          className={`operational-card-grid goals-card-grid grid grid-cols-1 gap-4 ${sortedGoals.length > 1 ? 'md:grid-cols-2' : ''}`}
        >
          <AnimatePresence>
            {sortedGoals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                transactions={transactions}
                onEdit={handleOpen}
                onDelete={handleDelete}
                onContribute={handleContribute}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={handleClose} title={editing ? 'Editar meta' : 'Nova meta'}>
        <div ref={check.formRef} className="space-y-4">
          <Input
            label="Nome da meta"
            placeholder="Viagem de férias"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            onBlur={check.leave('name')}
            error={check.errors.name}
          />

          <MoneyInput
            label="Quanto você quer juntar? (R$)"
            placeholder="10.000,00"
            value={form.targetAmount}
            onChange={(targetAmount) => setForm((f) => ({ ...f, targetAmount }))}
            onBlur={check.leave('targetAmount')}
            error={check.errors.targetAmount}
          />

          {form.hasSavings ? (
            <div className="space-y-1.5">
              <MoneyInput
                label="Quanto já tem guardado? (R$)"
                placeholder="2.000,00"
                value={form.currentAmount}
                onChange={(currentAmount) => setForm((f) => ({ ...f, currentAmount }))}
                onBlur={check.leave('currentAmount')}
                error={check.errors.currentAmount}
              />
              <p className="text-xs leading-relaxed text-[--text-secondary]">
                Daqui para a frente, use “Registrar aporte” para guardar mais.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, hasSavings: true }))}
              className="min-h-11 text-sm font-bold text-[--text-brand] hover:underline"
            >
              Já tenho uma parte guardada
            </button>
          )}

          <div>
            <label className="text-sm font-medium text-[--text-secondary] block mb-1.5">
              Ícone
            </label>
            <div className="flex gap-2 flex-wrap">
              {GOAL_ICONS.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, emoji: value }))}
                  aria-label={label}
                  aria-pressed={form.emoji === value}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all ${
                    form.emoji === value
                      ? 'border-[--brand-500] bg-[--brand-50]'
                      : 'border-[--border-default] hover:bg-[--bg-hover]'
                  }`}
                >
                  <Icon size={20} aria-hidden="true" strokeWidth={1.8} />
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Prazo (opcional)"
            type="date"
            value={form.deadline}
            onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
          />

          {form.deadline && (
            <div className="p-3 rounded-xl bg-[--brand-50] border border-[--brand-200] text-xs text-[--brand-700]">
              <Clock3 size={16} className="inline-block align-text-bottom" aria-hidden="true" />{' '}
              Prazo: {formatDate(form.deadline)} — restam{' '}
              {Math.max(
                0,
                Math.ceil((new Date(form.deadline) - new Date()) / (1000 * 60 * 60 * 24)),
              )}{' '}
              dias.
            </div>
          )}

          {saveError && (
            <p role="alert" className="text-sm text-[--danger-text]">
              {saveError}
            </p>
          )}
          <Button variant="primary" fullWidth onClick={handleSave} loading={loading}>
            {editing ? 'Salvar alterações' : 'Criar meta'}
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(contributing)}
        onClose={() => {
          setContributing(null)
          setContributionAmount('')
          setContributionDestination('')
          setContributionInstitution('')
        }}
        title={contributing ? `Aporte em ${contributing.name}` : 'Registrar aporte'}
      >
        {contributing && (
          <div ref={contributionCheck.formRef} className="space-y-4">
            <div className="rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-4">
              <p className="text-xs text-[--text-tertiary]">Situação atual</p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[--text-tertiary]">
                    Acumulado
                  </p>
                  <p className="mt-1 text-sm font-black text-[--text-primary]">
                    {formatCurrency(getGoalEffectiveCurrent(contributing, transactions))}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[--text-tertiary]">
                    Falta
                  </p>
                  <p className="mt-1 text-sm font-black text-[--text-primary]">
                    {formatCurrency(
                      buildGoalPlan({
                        ...contributing,
                        currentAmount: getGoalEffectiveCurrent(contributing, transactions),
                      }).remaining,
                    )}
                  </p>
                </div>
              </div>
            </div>

            <MoneyInput
              label="Valor do aporte (R$)"
              placeholder="500,00"
              value={contributionAmount}
              onChange={setContributionAmount}
              onBlur={contributionCheck.leave('amount')}
              error={contributionCheck.errors.amount}
            />

            <Input
              label="Onde o dinheiro ficará?"
              placeholder="Ex: Caixinha Viagem"
              value={contributionDestination}
              onChange={(event) => setContributionDestination(event.target.value)}
              onBlur={contributionCheck.leave('destination')}
              error={contributionCheck.errors.destination}
            />

            <Input
              label="Instituição (opcional)"
              placeholder="Ex: Nubank, Inter, Itaú"
              value={contributionInstitution}
              onChange={(event) => setContributionInstitution(event.target.value)}
            />

            <p className="text-xs leading-relaxed text-[--text-tertiary]">
              Este aporte será registrado como poupança e ficará vinculado à meta. O progresso passa
              a ser calculado pelo saldo inicial mais os movimentos vinculados.
            </p>

            {readMoney(contributionAmount) > 0 && (
              <div className="rounded-xl border border-[--brand-200] bg-[--brand-50] p-3 text-xs text-[--brand-700]">
                Novo acumulado:{' '}
                <strong>
                  {formatCurrency(
                    getGoalEffectiveCurrent(contributing, transactions) +
                      readMoney(contributionAmount) / 100,
                  )}
                </strong>
              </div>
            )}

            {contributionError && (
              <p role="alert" className="text-sm text-[--danger-text]">
                {contributionError}
              </p>
            )}
            <Button
              variant="primary"
              fullWidth
              onClick={handleContributionSave}
              loading={contributionLoading}
            >
              Confirmar aporte
            </Button>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(deleteCandidate)}
        onClose={() => setDeleteCandidate(null)}
        title="Excluir meta"
      >
        {deleteCandidate && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[--danger-border] bg-[--danger-bg] p-4">
              <p className="text-sm font-bold text-[--danger-text]">
                Excluir “{deleteCandidate.name}”?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[--danger-text]">
                A meta será removida, mas os movimentos de poupança já registrados permanecem no
                histórico financeiro. Eles deixam apenas de aparecer vinculados a uma meta ativa.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" fullWidth onClick={() => setDeleteCandidate(null)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                fullWidth
                className="bg-[--danger-icon] hover:opacity-90"
                onClick={confirmDelete}
                loading={deleteLoading}
              >
                Excluir meta
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
