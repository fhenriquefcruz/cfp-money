import React, { useState } from 'react'
import { detectNetwork, NETWORK_OPTIONS, networkName } from '../domain/cardNetwork'
import { normalizeCreditCard, paymentDay } from '../domain/creditCards'
import { maskCurrency, parseCurrency, pasteCurrency } from '../domain/currencyMask'
import { useFieldCheck } from '../hooks/useFieldCheck'
import { Button, Input, Select } from './ui'
import WalletCard from './WalletCard'

const EMPTY_CARD = { name: '', last4: '', network: '', day: '', limit: '', active: true }

// Basta o nome. O cartão ganha a cor do banco enquanto a pessoa escreve; o resto só aparece se pedir.
export default function CreditCardForm({ card, onSave, onCancel, saving, error, submitLabel }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_CARD,
    ...card,
    day: paymentDay(card) || '',
    limit: card?.limit ? maskCurrency(String(Math.round(card.limit * 100))) : '',
  }))
  const [more, setMore] = useState(Boolean(card))
  // Fica fora de `form` de propósito: serve só para descobrir a bandeira e nunca é salvo.
  const [firstSix, setFirstSix] = useState('')
  const [guess, setGuess] = useState('')
  const { formRef, errors, leave, checkAll } = useFieldCheck(form, {
    name: (value) => (value.trim() ? '' : 'Dê um nome ao cartão, como Nubank ou Cartão da Ana.'),
    last4: (value) => (!value || value.length === 4 ? '' : 'Faltam números: são 4.'),
    day: (value) => (!value || (value >= 1 && value <= 31) ? '' : 'Use um dia entre 1 e 31.'),
  })

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  // Vale a última ação: número reconhecido troca a bandeira; o não reconhecido só apaga um palpite.
  const changeFirstSix = (value) => {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setFirstSix(digits)
    if (digits.length < 6) return
    const network = detectNetwork(digits)
    if (network || guess) set('network', network)
    setGuess(network)
  }
  const networkHint =
    firstSix.length === 6 && guess
      ? `Parece ser ${networkName(guess)}. Se não for, troque em Bandeira.`
      : firstSix.length === 6 && !form.network
        ? 'Não reconhecemos esses números. Escolha em Bandeira.'
        : 'Com eles descobrimos a bandeira, como Visa, Mastercard ou Elo. Não ficam salvos.'

  const submit = () => {
    if (!checkAll()) return
    const day = Number(form.day) || 0
    onSave(
      normalizeCreditCard({
        ...form,
        ...(card?.closingDay ? { payDay: day } : { dueDay: day }),
        limit: parseCurrency(form.limit) || 0,
      }),
    )
  }

  return (
    <div
      ref={formRef}
      className="space-y-4"
      onKeyDown={(event) => {
        // Dentro de Nova transação não pode haver outro <form>; aqui o Enter salva só o cartão.
        if (event.key !== 'Enter' || event.target.tagName !== 'INPUT') return
        event.preventDefault()
        if (!saving) submit()
      }}
    >
      <WalletCard
        preview
        name={form.name.trim() || 'Seu cartão'}
        last4={form.last4}
        network={form.network}
        className="mx-auto max-w-[220px]"
      />
      <Input
        label="Nome do cartão"
        value={form.name}
        onChange={(event) => set('name', event.target.value)}
        placeholder="Ex.: Nubank"
        maxLength={60}
        onBlur={leave('name')}
        error={errors.name}
        autoFocus
      />
      {!more && (
        <button
          type="button"
          onClick={() => setMore(true)}
          className="min-h-11 text-sm font-bold text-[--text-brand] hover:underline"
        >
          Mais dados do cartão (opcional)
        </button>
      )}
      {more && (
        <>
          <div>
            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <Input
                label="6 primeiros números"
                value={firstSix}
                onChange={(event) => changeFirstSix(event.target.value)}
                inputMode="numeric"
                autoComplete="off"
                placeholder="Opcional"
                aria-describedby="card-network-hint"
                autoFocus={!card}
              />
              <Select
                label="Bandeira"
                value={form.network || ''}
                onChange={(event) => {
                  setGuess('')
                  set('network', event.target.value)
                }}
              >
                <option value="">Não sei</option>
                {NETWORK_OPTIONS.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
            <p
              id="card-network-hint"
              role="status"
              className="mt-1.5 text-xs text-[--text-tertiary]"
            >
              {networkHint}
            </p>
          </div>
          <div className="grid grid-cols-2 items-start gap-3">
            <Input
              label="Últimos 4 números"
              value={form.last4}
              onChange={(event) => set('last4', event.target.value.replace(/\D/g, '').slice(-4))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Opcional"
              onBlur={leave('last4')}
              error={errors.last4}
            />
            <Input
              label="Dia do pagamento"
              value={form.day}
              onChange={(event) => set('day', event.target.value.replace(/\D/g, '').slice(0, 2))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Opcional"
              onBlur={leave('day')}
              error={errors.day}
            />
          </div>
          <Input
            label="Limite"
            value={form.limit}
            onChange={(event) => set('limit', maskCurrency(event.target.value))}
            onPaste={pasteCurrency((value) => set('limit', value))}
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
