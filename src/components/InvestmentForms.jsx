import React, { useRef, useState } from 'react'
import { localTodayIso } from '../domain/investmentDates'
import {
  INVESTMENT_KINDS,
  applyInvestmentMovement,
  centsToInput,
  normalizeInvestmentFields,
  parseMoneyToCents,
} from '../domain/investments'
import { moneyProblem } from '../domain/tolerantInput'
import { useFieldCheck } from '../hooks/useFieldCheck'
import MoneyInput from './MoneyInput'
import { Button, Input, Modal, Select } from './ui'

const pastDate = (value) => {
  if (!value) return 'Escolha a data.'
  return value > localTodayIso() ? 'Escolha hoje ou um dia que já passou.' : ''
}

// Mesmo envio para os dois formulários: valida, trava o clique duplo e mostra o erro.
function useSubmit(check, prepare, onSave, onClose) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  const submit = async (event) => {
    event.preventDefault()
    if (lock.current || !check.checkAll()) return
    let changes
    try {
      changes = prepare()
    } catch (validationError) {
      setError(validationError.message)
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await onSave(changes)
      onClose()
    } catch (saveError) {
      setError(
        saveError.userMessage ||
          'Não foi possível salvar. Confira a conexão e a lista antes de tentar novamente.',
      )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return { error, busy, submit, formRef: check.formRef }
}

function FormModal({ title, form, submitLabel, onClose, children }) {
  const { error, busy, submit, formRef } = form
  return (
    <Modal
      isOpen
      title={title}
      onClose={() => !busy && onClose()}
      closeOnBackdrop={false}
      closeOnEscape={!busy}
    >
      <form ref={formRef} className="space-y-4" onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {children}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-[--danger-text]">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function InvestmentForm({ investment, onSave, onClose }) {
  const [fields, setFields] = useState(() => ({
    name: investment?.name ?? '',
    kind: investment?.kind ?? 'fixed_income',
    institution: investment?.institution ?? '',
    invested: investment ? centsToInput(investment.investedCents) : '',
    current: investment ? centsToInput(investment.currentCents) : '',
    valuedAt: investment?.valuedAt ?? localTodayIso(),
    maturityDate: investment?.maturityDate ?? '',
  }))
  const bind = (key) => ({
    value: fields[key],
    onChange: (event) => {
      const { value } = event.target
      setFields((previous) => ({ ...previous, [key]: value }))
    },
  })

  const check = useFieldCheck(fields, {
    name: (value) => (value.trim() ? '' : 'Dê um nome, como CDB ou Tesouro.'),
    invested: (value) => moneyProblem(value, { zero: true }),
    current: (value) => moneyProblem(value, { optional: true, zero: true }),
    valuedAt: pastDate,
  })
  const [showMore, setShowMore] = useState(Boolean(investment))

  const form = useSubmit(
    check,
    () =>
      normalizeInvestmentFields(
        {
          ...fields,
          investedCents: parseMoneyToCents(fields.invested),
          currentCents: parseMoneyToCents(fields.current || fields.invested),
        },
        localTodayIso(),
      ),
    onSave,
    onClose,
  )

  return (
    <FormModal
      title={investment ? 'Editar investimento' : 'Novo investimento'}
      submitLabel={investment ? 'Salvar alterações' : 'Adicionar'}
      form={form}
      onClose={onClose}
    >
      <Input
        label="Nome"
        required
        maxLength={80}
        placeholder="CDB, Tesouro…"
        {...bind('name')}
        onBlur={check.leave('name')}
        error={check.errors.name}
      />
      <Select label="Tipo" {...bind('kind')}>
        {Object.entries(INVESTMENT_KINDS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </Select>
      <MoneyInput
        label="Valor aplicado (R$)"
        required
        value={fields.invested}
        onChange={(invested) => setFields((previous) => ({ ...previous, invested }))}
        onBlur={check.leave('invested')}
        error={check.errors.invested}
      />
      {!showMore && (
        <button
          type="button"
          onClick={() => setShowMore(true)}
          className="min-h-11 text-left text-sm font-bold text-[--text-brand] hover:underline"
        >
          Valor de hoje, vencimento e instituição
        </button>
      )}
      {showMore && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MoneyInput
            label="Valor atual (R$)"
            placeholder="Igual ao aplicado"
            autoFocus={!investment}
            value={fields.current}
            onChange={(current) => setFields((previous) => ({ ...previous, current }))}
            onBlur={check.leave('current')}
            error={check.errors.current}
          />
          <Input
            label="Data do valor atual"
            type="date"
            required
            {...bind('valuedAt')}
            error={check.errors.valuedAt}
          />
          <Input label="Vencimento (opcional)" type="date" {...bind('maturityDate')} />
          <Input label="Instituição (opcional)" maxLength={120} {...bind('institution')} />
        </div>
      )}
    </FormModal>
  )
}

const MOVEMENTS = {
  valuation: [
    'Atualizar valor',
    'Valor atual (R$)',
    'Use o valor que aparece hoje na instituição.',
  ],
  contribution: ['Aporte', 'Valor do aporte (R$)', 'Soma ao valor aplicado e ao valor atual.'],
  withdrawal: [
    'Resgate',
    'Valor do resgate (R$)',
    'O valor aplicado cai na mesma proporção, para não mudar a rentabilidade do restante.',
  ],
}

export function InvestmentMovementForm({ investment, onSave, onClose }) {
  const [type, setType] = useState('valuation')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(localTodayIso())
  const [, amountLabel, help] = MOVEMENTS[type]

  const check = useFieldCheck(
    { amount, date },
    { amount: (value) => moneyProblem(value, { zero: type === 'valuation' }), date: pastDate },
  )

  const form = useSubmit(
    check,
    () =>
      applyInvestmentMovement(
        investment,
        { type, amountCents: parseMoneyToCents(amount), date },
        localTodayIso(),
      ),
    onSave,
    onClose,
  )

  return (
    <FormModal
      title={`Movimentar ${investment.name}`}
      submitLabel="Confirmar"
      form={form}
      onClose={onClose}
    >
      <Select label="O que aconteceu?" value={type} onChange={(e) => setType(e.target.value)}>
        {Object.entries(MOVEMENTS).map(([id, [label]]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </Select>
      <MoneyInput
        label={amountLabel}
        required
        value={amount}
        onChange={setAmount}
        onBlur={check.leave('amount')}
        error={check.errors.amount}
      />
      {type === 'valuation' && (
        <Input
          label="Data do valor"
          type="date"
          required
          value={date}
          error={check.errors.date}
          onChange={(e) => setDate(e.target.value)}
        />
      )}
      <p className="text-xs text-[--text-secondary]">{help}</p>
    </FormModal>
  )
}
