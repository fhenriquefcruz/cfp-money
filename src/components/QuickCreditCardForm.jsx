import { useState } from 'react'
import { useCreditCards } from '../contexts/AppContext'
import { normalizeCreditCard } from '../domain/creditCards'
import { Button, Input } from './ui'

const EMPTY_CARD = { name: '', closingDay: '', dueDay: '' }

export default function QuickCreditCardForm({ onCreated, onCancel }) {
  const { createCreditCard } = useCreditCards()
  const [card, setCard] = useState(EMPTY_CARD)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const update = (field) => (event) => {
    setCard((current) => ({ ...current, [field]: event.target.value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  const save = async () => {
    const nextErrors = {}
    if (!card.name.trim()) nextErrors.name = 'Informe um nome para identificar o cartão.'
    for (const field of ['closingDay', 'dueDay']) {
      const day = Number(card[field])
      if (!Number.isInteger(day) || day < 1 || day > 31) {
        nextErrors[field] = 'Use um dia entre 1 e 31.'
      }
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setSaving(true)
    try {
      const id = await createCreditCard(normalizeCreditCard(card))
      onCreated(id)
    } catch {
      setErrors({ form: 'Não foi possível cadastrar o cartão. Tente novamente.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-label="Cadastrar cartão durante a transação"
      className="space-y-3 rounded-xl border border-[--brand-200] bg-[--bg-surface] p-3"
    >
      <div>
        <p className="text-sm font-bold text-[--text-primary]">Identifique este cartão</p>
        <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
          Nome e dias da fatura bastam para separar o valor a pagar em cada mês. Não informe o
          número do cartão.
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
          O fechamento define em qual vencimento a compra será incluída.
        </p>
      </div>
      <Input
        label="Nome do cartão"
        value={card.name}
        onChange={update('name')}
        placeholder="Ex.: Cartão do banco"
        error={errors.name}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Fecha dia"
          type="number"
          min="1"
          max="31"
          value={card.closingDay}
          onChange={update('closingDay')}
          error={errors.closingDay}
        />
        <Input
          label="Vence dia"
          type="number"
          min="1"
          max="31"
          value={card.dueDay}
          onChange={update('dueDay')}
          error={errors.dueDay}
        />
      </div>
      {errors.form && (
        <p role="alert" className="text-xs text-[--danger-text]">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" size="sm" onClick={save} loading={saving}>
          Salvar e usar cartão
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
        )}
      </div>
    </section>
  )
}
