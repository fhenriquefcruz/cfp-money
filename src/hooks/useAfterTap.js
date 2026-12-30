import { useCallback, useEffect, useRef } from 'react'

let pressing = false

if (typeof window !== 'undefined') {
  const release = () => (pressing = false)
  window.addEventListener('pointerdown', () => (pressing = true), true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
}

// Mostra o aviso só depois que o dedo solta: antes disso, ele empurraria o botão apertado.
// Fechar a tela cancela o que ainda não apareceu.
export function useAfterTap() {
  const timers = useRef(new Set())
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])
  return useCallback((action) => {
    const wait = (time) => {
      const timer = setTimeout(() => {
        timers.current.delete(timer)
        if (pressing) wait(50)
        else action()
      }, time)
      timers.current.add(timer)
    }
    wait(150)
  }, [])
}
