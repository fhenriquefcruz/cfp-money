import React from 'react'
import { maskCurrency, pasteCurrency } from '../domain/currencyMask'

// Valor que entra pelos centavos, como nos aplicativos de banco.
export default function CurrencyInput({
  id,
  label,
  value,
  onChange,
  error,
  placeholder = '0,00',
  required,
}) {
  const generatedId = React.useId()
  const inputId = id || generatedId
  const errorId = `${inputId}-error`
  const [pasteProblem, setPasteProblem] = React.useState('')
  const problem = pasteProblem || error
  const change = (next) => {
    setPasteProblem('')
    onChange(next)
  }

  return (
    <div>
      {label && (
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-[--text-secondary] block mb-1.5"
        >
          {label}
          {required && (
            <span aria-hidden="true" className="ml-0.5 text-[--danger-text]">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[--text-secondary] pointer-events-none">
          R$
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          required={required}
          aria-invalid={problem ? 'true' : undefined}
          aria-describedby={problem ? errorId : undefined}
          placeholder={placeholder}
          value={value}
          onChange={(e) => change(maskCurrency(e.target.value))}
          onPaste={pasteCurrency(change, setPasteProblem)}
          onKeyDown={(e) => {
            const allowed = [
              'Backspace',
              'Delete',
              'Tab',
              'ArrowLeft',
              'ArrowRight',
              'ArrowUp',
              'ArrowDown',
            ]
            if (allowed.includes(e.key) || e.ctrlKey || e.metaKey) return
            if (!/^\d$/.test(e.key)) e.preventDefault()
          }}
          className={`w-full bg-[--bg-surface] border rounded-xl pl-10 pr-4 py-3 text-xl font-black
            text-[--text-primary] placeholder:text-[--text-tertiary] focus:outline-none
            focus:ring-2 focus:ring-[--brand-500] transition-all
            ${problem ? 'border-[--danger-icon]' : 'border-[--border-default]'}`}
        />
      </div>
      {problem && (
        <p id={errorId} className="text-xs text-[--danger-text] mt-1">
          {problem}
        </p>
      )}
    </div>
  )
}
