import React, { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { NO_INTERNET, useSaving } from '../hooks/useSaving'
import { SLOW_AFTER } from '../hooks/useWait'
import SavingActions from './SavingActions'
import { Button } from './ui'

const notify = vi.hoisted(() => vi.fn())
vi.mock('../contexts/AppContext', () => ({
  useNotifications: () => ({ showNotification: notify }),
}))

let pending
const save = vi.fn(() => new Promise((resolve, reject) => pending.push({ resolve, reject })))

// Uma janela que continua montada entre uma abertura e outra, como a de transações.
function Screen() {
  const [open, setOpen] = useState(true)
  const saving = useSaving(() => setOpen(false))
  return open ? (
    <SavingActions saving={saving}>
      <Button
        loading={saving.busy}
        onClick={() => saving.run(save, 'Não deu certo.', 'conta “Inter”')}
      >
        Salvar
      </Button>
    </SavingActions>
  ) : (
    <button onClick={() => setOpen(true)}>Abrir</button>
  )
}

const press = (name) => fireEvent.click(screen.getByRole('button', { name }))
const settle = (action) => act(async () => action())

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  pending = []
  render(<Screen />)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('enquanto salva não fecha nem repete; ao terminar, fecha sozinha', async () => {
  press('Salvar')
  press('Salvando')
  expect(save).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  await settle(() => pending[0].resolve())
  expect(screen.getByRole('button', { name: 'Abrir' })).toBeVisible()
  expect(notify).not.toHaveBeenCalled()
})

test('fechada na demora, a gravação antiga não mexe na janela seguinte e avisa ao terminar', async () => {
  press('Salvar')
  act(() => vi.advanceTimersByTime(SLOW_AFTER))
  expect(screen.getByRole('status')).toHaveTextContent('avisamos quando terminar')
  press('Fechar')
  press('Abrir')
  expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled()

  press('Salvar')
  await settle(() => pending[0].resolve())
  expect(notify).toHaveBeenCalledWith('Pronto: a alteração foi salva.')
  expect(screen.getByRole('button', { name: 'Salvando' })).toBeVisible()
  await settle(() => pending[1].resolve())
  expect(screen.getByRole('button', { name: 'Abrir' })).toBeVisible()
})

test('o erro aparece na janela, ou em aviso se ela já foi fechada', async () => {
  press('Salvar')
  await settle(() => pending[0].reject(new Error('falhou')))
  expect(screen.getByRole('alert')).toHaveTextContent('Não deu certo.')

  press('Salvar')
  act(() => vi.advanceTimersByTime(SLOW_AFTER))
  press('Fechar')
  await settle(() => pending[1].reject(new Error('falhou')))
  expect(notify).toHaveBeenCalledWith('Não foi salvo: conta “Inter”. Faça de novo.', 'error')
})

test('sem internet, o envio nem começa', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  press('Salvar')
  expect(save).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent(NO_INTERNET)
})
