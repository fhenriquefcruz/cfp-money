import React, { useState } from 'react'
import clsx from 'clsx'
import { useWait } from '../hooks/useWait'
import { Button } from './ui'

const NOTES = {
  slow: 'Está demorando mais que o normal. Confira a sua internet.',
  offline: 'Você está sem internet. Confira o Wi-Fi ou os dados do celular.',
}

// Mostra o que está sendo feito e o lugar do que vai aparecer, no lugar da rodinha.
export default function Working({ label, lines = 3, onRetry, className }) {
  const [attempt, setAttempt] = useState(0)
  const wait = useWait(true, attempt)
  const retry = () => {
    setAttempt((count) => count + 1)
    onRetry()
  }
  return (
    <div className={clsx('working w-full', className)}>
      <p role="status" className="text-sm font-semibold text-[--text-secondary]">
        {label}
        {wait && (
          <span className="mt-1 block text-xs font-normal text-[--text-tertiary]">
            {NOTES[wait]}
          </span>
        )}
      </p>
      <div aria-hidden="true" className="mt-3 space-y-2.5">
        {Array.from({ length: lines }, (_, index) => (
          <span
            key={index}
            className="working__line block h-3 rounded-full"
            style={{ width: `${100 - index * 18}%` }}
          />
        ))}
      </div>
      {wait === 'slow' && onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={retry}>
          Tentar de novo
        </Button>
      )}
    </div>
  )
}
