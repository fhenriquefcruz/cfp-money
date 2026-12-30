import { useEffect, useRef, useState } from 'react'
import { useNotifications } from '../contexts/AppContext'
import { useWait } from './useWait'

export const NO_INTERNET =
  'Você está sem internet. O que digitou continua aqui: salve quando ela voltar.'

// Envio de uma janela. Trava o toque duplo; se demorar, deixa fechar e avisa quando terminar.
// Cada fechamento encerra uma visita: um envio antigo não fecha nem destrava a janela seguinte.
// `announce: false` quando os dados já avisam que deu certo; o erro sai sempre daqui.
export function useSaving(onClose, { announce = true } = {}) {
  const { showNotification } = useNotifications()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const visit = useRef(0)
  const wait = useWait(busy)
  const locked = busy && !wait

  const release = () => {
    lock.current = false
    setBusy(false)
  }
  useEffect(
    () => () => {
      visit.current += 1
    },
    [],
  )

  const close = () => {
    if (locked) return
    visit.current += 1
    release()
    setError('')
    onClose()
  }

  // `failure` é o texto do erro, ou uma função que o escolhe. `name` diz o que se perdeu
  // se a falha vier com a janela já fechada.
  const run = async (action, failure, name) => {
    if (lock.current) return
    if (navigator.onLine === false) {
      setError(NO_INTERNET)
      return
    }
    const started = visit.current
    const isOpen = () => started === visit.current
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await action(isOpen)
      if (isOpen()) {
        release()
        onClose()
      } else if (announce) showNotification('Pronto: a alteração foi salva.')
    } catch (problem) {
      console.error('Falha ao salvar:', problem)
      const text = typeof failure === 'function' ? failure(problem) : failure
      if (isOpen()) {
        release()
        setError(text)
      } else showNotification(name ? `Não foi salvo: ${name}. Faça de novo.` : text, 'error')
    }
  }

  // O que a janela precisa para só fechar quando pode: `<Modal {...saving.modal}>`.
  const modal = { onClose: close, closeOnBackdrop: !locked, closeOnEscape: !locked }
  return { busy, error, setError, wait, locked, close, modal, run }
}
