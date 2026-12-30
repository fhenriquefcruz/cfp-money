import React, { useState } from 'react'
import { normalizeCreditCard } from '../domain/creditCards'
import { maskCurrency, parseCurrency } from '../domain/currencyMask'
import { Button, Input } from './ui'
import WalletCard from './WalletCard'

const EMPTY_CARD = { name: '', last4: '', dueDay: '', limit: '', active: true }

// Basta o nome. O cartão ganha a cor do banco enquanto a pessoa escreve; o resto só aparece se pedir.
export default function CreditCardForm({ card, onSave, onCancel, saving, error, submitLabel }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_CARD,
    ...card,
    dueDay: card?.dueDay || '',
    limit: card?.limit ? maskCurrency(String(Math.round(card.limit * 100))) : '',
  }))
  const [more, setMore] = useState(Boolean(card))
  const [errors, setErrors] = useState({})

  const set = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  const submit = () => {
    const next = {}
    if (!form.name.trim()) next.name = 'Dê um nome ao cartão, como Nubank ou Cartão da Ana.'
    if (form.last4 && form.last4.length !== 4) next.last4 = 'Faltam números: são 4.'
    if (form.dueDay && !(form.dueDay >= 1 && form.dueDay <= 31))
      next.dueDay = 'Use um dia entre 1 e 31.'
    setErrors(next)
    if (next.last4 || next.dueDay) setMore(true)
    if (Object.keys(next).length) return
    onSave(normalizeCreditCard({ ...form, limit: parseCurrency(form.limit) || 0 }))
  }

  return (
    <div className="space-y-4">
      <WalletCard
        name={form.name.trim() || 'Seu cartão'}
        last4={form.last4}
        className="mx-auto max-w-[220px]"
      />
      <Input
        label="Nome do cartão"
        value={form.name}
        onChange={(event) => set('name', event.target.value)}
        placeholder="Ex.: Nubank"
        maxLength={60}
        error={errors.name}
      />
      {!more && (
        <button
          type="button"
          onClick={() => setMore(true)}
          className="min-h-11 text-sm font-bold text-[--text-brand] hover:underline"
        >
          Final do cartão, dia e limite
        </button>
      )}
      {more && (
        <>
          <div className="grid grid-cols-2 items-start gap-3">
            <Input
              label="Últimos 4 números"
              value={form.last4}
              onChange={(event) => set('last4', event.target.value.replace(/\D/g, '').slice(-4))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Opcional"
              error={errors.last4}
            />
            <Input
              label="Dia que costuma pagar"
              value={form.dueDay}
              onChange={(event) => set('dueDay', event.target.value.replace(/\D/g, '').slice(0, 2))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Opcional"
              error={errors.dueDay}
            />
          </div>
          <Input
            label="Limite"
            value={form.limit}
            onChange={(event) => set('limit', maskCurrency(event.target.value))}
            inputMode="decimal"
            autoComplete="off"
            placeholder="Opcional"
          />
          {card && (
            <label className="flex min-h-11 items-center gap-3 text-sm text-[--text-primary]">
              <input
                type="checkbox"
                checked={form.active !== false}
                onChange={(event) => set('active', event.target.checked)}
                className="h-5 w-5 accent-[--brand-600]"
              />
              Aparece em novas compras
            </label>
          )}
        </>
      )}
      <p className="text-xs text-[--text-tertiary]">
        Nunca informe o número completo, o código de segurança nem a senha.
      </p>
      {error && (
        <p role="alert" className="text-xs font-semibold text-[--danger-text]">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button type="button" variant="primary" onClick={submit} loading={saving}>
          {submitLabel || 'Salvar cartão'}
        </Button>
      </div>
    </div>
  )
}
