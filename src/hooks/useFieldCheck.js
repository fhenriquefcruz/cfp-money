import { useRef, useState } from 'react'
import { useAfterTap } from './useAfterTap'

// Confere cada campo quando a pessoa sai dele. Campo vazio só é cobrado ao enviar.
// `rules` tem uma função por campo, que devolve a frase do problema ou vazio.
export function useFieldCheck(values, rules) {
  const formRef = useRef(null)
  const afterTap = useAfterTap()
  const [seen, setSeen] = useState({})
  const errors = Object.fromEntries(
    Object.keys(rules).map((name) => [name, (seen[name] && rules[name](values[name])) || '']),
  )
  return {
    formRef,
    errors,
    leave: (name) => () => {
      if (!String(values[name] ?? '').trim()) return
      afterTap(() => setSeen((current) => ({ ...current, [name]: true })))
    },
    reset: () => setSeen({}),
    // Mostra tudo o que falta e leva o foco ao primeiro campo com problema.
    checkAll: () => {
      const valid = Object.keys(rules).every((name) => !rules[name](values[name]))
      setSeen(Object.fromEntries(Object.keys(rules).map((name) => [name, true])))
      if (!valid) {
        setTimeout(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus())
      }
      return valid
    },
  }
}

export const submitWith = (action) => (event) => {
  event.preventDefault()
  action()
}
