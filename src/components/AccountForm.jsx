import React, { useRef, useState } from 'react'
import {
  ACCOUNT_ICONS,
  ACCOUNT_TYPES,
  accountBalanceInput,
  normalizeAccountFields,
  parseAccountBalance,
} from '../domain/accounts'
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
  const change = (key) => (event) =>
    setFields((current) => ({ ...current, [key]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (lock.current) return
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
      <form className="space-y-4" onSubmit={submit}>
        <Input
          label="Nome da conta"
          required
          maxLength={80}
          value={fields.name}
          onChange={change('name')}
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
          label="Instituição"
          required={['bank', 'broker'].includes(fields.type)}
          maxLength={120}
          value={fields.institution}
          onChange={change('institution')}
          disabled={busy}
        />
        <Input
          label="Saldo inicial (R$)"
          required
          inputMode="decimal"
          maxLength={14}
          value={fields.balance}
          onChange={change('balance')}
          disabled={busy}
        />
        <p className="text-xs text-[--text-secondary]">
          Valor declarado por você. Use vírgula ou ponto decimal, sem separador de milhar.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Cor"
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
