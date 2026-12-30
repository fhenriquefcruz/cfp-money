import React from 'react'
import { readMoney, readPastedMoney, writeMoney } from '../domain/tolerantInput'
import { Input } from './ui'

// Aceita "1234,5", "1.234,50" ou "R$ 1.234" e, ao sair do campo, mostra como o valor foi lido.
export default function MoneyInput({ value, onChange, onBlur, ...props }) {
  return (
    <Input
      inputMode="decimal"
      autoComplete="off"
      {...props}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onPaste={(event) => {
        const cents = readPastedMoney(event.clipboardData.getData('text'))
        if (cents === null) return
        event.preventDefault()
        onChange(writeMoney(cents))
      }}
      onBlur={(event) => {
        const cents = readMoney(value)
        if (cents !== null) onChange(writeMoney(cents))
        onBlur?.(event)
      }}
    />
  )
}
