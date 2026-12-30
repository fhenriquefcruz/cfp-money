import React, { useRef, useState } from 'react'
import { localTodayIso } from '../domain/investmentDates'
import {
  INVESTMENT_KINDS,
  applyInvestmentMovement,
  centsToInput,
  normalizeInvestmentFields,
  parseMoneyToCents,
} from '../domain/investments'
import MoneyInput from './MoneyInput'
import { Button, Input, Modal, Select } from './ui'

// Mesmo envio para os dois formulários: valida, trava o clique duplo e mostra o erro.
function useSubmit(prepare, onSave, onClose) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  const submit = async (event) => {
    event.preventDefault()
    if (lock.current) return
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

  return { error, busy, submit }
}

function FormModal({ title, form, submitLabel, onClose, children }) {
  const { error, busy, submit } = form
  return (
    <Modal
      isOpen
      title={title}
      onClose={() => !busy && onClose()}
      closeOnBackdrop={false}
      closeOnEscape={!busy}
    >
      <form className="space-y-4" onSubmit={submit}>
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

  const form = useSubmit(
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
      <Input label="Nome" required maxLength={80} placeholder="CDB, Tesouro…" {...bind('name')} />
      <Select label="Tipo" {...bind('kind')}>
        {Object.entries(INVESTMENT_KINDS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </Select>
      <Input label="Instituição (opcional)" maxLength={120} {...bind('institution')} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MoneyInput
          label="Valor aplicado (R$)"
          required
          value={fields.invested}
          onChange={(invested) => setFields((previous) => ({ ...previous, invested }))}
        />
        <MoneyInput
          label="Valor atual (R$)"
          placeholder="Igual ao aplicado"
          value={fields.current}
          onChange={(current) => setFields((previous) => ({ ...previous, current }))}
        />
        <Input label="Data do valor atual" type="date" required {...bind('valuedAt')} />
        <Input label="Vencimento (opcional)" type="date" {...bind('maturityDate')} />
      </div>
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

  const form = useSubmit(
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
      <MoneyInput label={amountLabel} required value={amount} onChange={setAmount} />
      {type === 'valuation' && (
        <Input
          label="Data do valor"
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      )}
      <p className="text-xs text-[--text-secondary]">{help}</p>
    </FormModal>
  )
}
