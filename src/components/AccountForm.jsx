import React, { useRef, useState } from 'react'
import {
  ACCOUNT_ICONS,
  ACCOUNT_TYPES,
  accountBalanceInput,
  normalizeAccountFields,
  parseAccountBalance,
} from '../domain/accounts'
import { useFieldCheck } from '../hooks/useFieldCheck'
import MoneyInput from './MoneyInput'
import { Button, Input, Modal, Select } from './ui'

export default function AccountForm({ account, onClose, onSave }) {
  const [fields, setFields] = useState(() => ({
    name: account?.name ?? '',
    type: account?.type ?? 'bank',
    institution: account?.institution ?? '',
    color: account?.color ?? '#3478c9',
    icon: account?.icon ?? 'landmark',
    balance: accountBalanceInput(account?.initialBalanceCents ?? 0),
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [showLook, setShowLook] = useState(false)
  const needsInstitution = ['bank', 'broker'].includes(fields.type)
  const check = useFieldCheck(fields, {
    name: (value) => (value.trim() ? '' : 'Dê um nome à conta, como "Conta do dia a dia".'),
    institution: (value) =>
      !needsInstitution || value.trim() ? '' : 'Diga o nome do banco ou da corretora.',
    balance: (value) => {
      try {
        parseAccountBalance(value)
        return ''
      } catch (problem) {
        return problem.message
      }
    },
  })
  const change = (key) => (event) =>
    setFields((current) => ({ ...current, [key]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (lock.current || !check.checkAll()) return
    let input
    try {
      input = normalizeAccountFields({
        ...fields,
        initialBalanceCents: parseAccountBalance(fields.balance),
      })
    } catch (validationError) {
      setError(validationError.message)
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await onSave(input)
      onClose()
    } catch {
      setError(
        'Não foi possível salvar a conta. Confira a conexão e a lista antes de tentar novamente.',
      )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Modal
      isOpen
      title={account ? 'Editar conta' : 'Nova conta'}
      onClose={() => {
        if (!lock.current) onClose()
      }}
      closeOnBackdrop={!busy}
      closeOnEscape={!busy}
    >
      <form ref={check.formRef} className="space-y-4" onSubmit={submit} noValidate>
        <Input
          label="Nome da conta"
          required
          maxLength={80}
          value={fields.name}
          onChange={change('name')}
          onBlur={check.leave('name')}
          error={check.errors.name}
          disabled={busy}
        />
        <Select label="Tipo de conta" value={fields.type} onChange={change('type')} disabled={busy}>
          {Object.entries(ACCOUNT_TYPES).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
        <Input
          label={needsInstitution ? 'Instituição' : 'Instituição (opcional)'}
          required={needsInstitution}
          maxLength={120}
          value={fields.institution}
          onChange={change('institution')}
          onBlur={check.leave('institution')}
          error={check.errors.institution}
          disabled={busy}
        />
        <MoneyInput
          label="Saldo inicial (R$)"
          // O teclado de números do iPhone não tem o sinal de menos, e a conta pode começar negativa.
          inputMode="text"
          required
          value={fields.balance}
          onChange={(balance) => setFields((current) => ({ ...current, balance }))}
          onBlur={check.leave('balance')}
          error={check.errors.balance}
          disabled={busy}
        />
        {!showLook && (
          <button
            type="button"
            onClick={() => setShowLook(true)}
            className="min-h-11 text-sm font-bold text-[--text-brand] hover:underline"
          >
            Escolher cor e ícone
          </button>
        )}
        {showLook && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Cor"
              autoFocus
              type="color"
              value={fields.color}
              onChange={change('color')}
              disabled={busy}
              className="min-h-11"
            />
            <Select label="Ícone" value={fields.icon} onChange={change('icon')} disabled={busy}>
              {Object.entries(ACCOUNT_ICONS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        )}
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
            {account ? 'Salvar alterações' : 'Criar conta'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
