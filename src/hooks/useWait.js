import { useEffect, useState } from 'react'

export const SLOW_AFTER = 8000

// Nenhuma espera fica sem notícia: diz quando demorou demais e quando a causa é a internet.
export function useWait(waiting) {
  const [state, setState] = useState('')

  useEffect(() => {
    if (!waiting) return undefined
    let slow = false
    const update = () => setState(navigator.onLine === false ? 'offline' : slow ? 'slow' : '')
    const timer = setTimeout(() => {
      slow = true
      update()
    }, SLOW_AFTER)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
      setState('')
    }
  }, [waiting])

  return state
}
