import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SLOW_AFTER } from '../hooks/useWait'
import { Button } from './ui'
import Working from './Working'

const setOnline = (online) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('o botão diz o que está fazendo, trava e avisa quando demora ou falta internet', () => {
  const { rerender } = render(<Button loading>Salvar {3} contas</Button>)
  const button = screen.getByRole('button')
  expect(button).toHaveTextContent('Salvando 3 contas')
  expect(button).toBeDisabled()
  expect(button).toHaveAttribute('aria-busy', 'true')

  act(() => vi.advanceTimersByTime(SLOW_AFTER))
  expect(button).toHaveTextContent('Ainda salvando 3 contas')
  setOnline(false)
  expect(button).toHaveTextContent('Esperando a internet voltar')
  setOnline(true)
  expect(button).toHaveTextContent('Ainda salvando 3 contas')

  rerender(<Button>Salvar {3} contas</Button>)
  expect(button).toHaveTextContent('Salvar 3 contas')
  expect(button).toBeEnabled()
})

test('desativar por outro motivo não destrava o botão ocupado', () => {
  render(
    <Button loading disabled={false}>
      Salvar
    </Button>,
  )
  expect(screen.getByRole('button')).toBeDisabled()
})

test('a espera da tela só oferece tentar de novo quando demora', () => {
  const retry = vi.fn()
  render(<Working label="Buscando as suas contas" onRetry={retry} />)
  expect(screen.getByRole('status')).toHaveTextContent('Buscando as suas contas')
  expect(screen.queryByRole('button')).toBeNull()
  act(() => vi.advanceTimersByTime(SLOW_AFTER))
  expect(screen.getByRole('status')).toHaveTextContent('Está demorando mais que o normal')
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(retry).toHaveBeenCalledOnce()
})
