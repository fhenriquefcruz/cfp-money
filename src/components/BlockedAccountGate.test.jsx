import React from 'react'
import { render, screen } from '@testing-library/react'
import { onSnapshot } from 'firebase/firestore'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import BlockedAccountGate from './BlockedAccountGate'

const auth = vi.hoisted(() => ({ current: {} }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth.current }))
vi.mock('../services/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), onSnapshot: vi.fn() }))

const show = (path, data) => {
  onSnapshot.mockImplementation((_ref, next) => {
    next({ data: () => data })
    return () => {}
  })
  render(
    <MemoryRouter initialEntries={[path]}>
      <BlockedAccountGate>
        <p>Conteúdo</p>
      </BlockedAccountGate>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  onSnapshot.mockReset()
  auth.current = { user: { uid: 'ana' }, isAdmin: false }
})

test('conta bloqueada não abre as telas, mas abre o Perfil', () => {
  show('/dashboard', { blocked: true })
  expect(screen.queryByText('Conteúdo')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Abrir Perfil' })).toHaveAttribute('href', '/profile')
})

test('o Perfil da conta bloqueada continua aberto', () => {
  show('/profile', { blocked: true })
  expect(screen.getByText('Conteúdo')).toBeInTheDocument()
})

test('conta com plano antigo vencido usa tudo normalmente', () => {
  show('/reports', { plan: 'premium', premiumUntil: null, blocked: false })
  expect(screen.getByText('Conteúdo')).toBeInTheDocument()
})

test('administrador não é bloqueado', () => {
  auth.current = { user: { uid: 'ana' }, isAdmin: true }
  show('/dashboard', { blocked: true })
  expect(screen.getByText('Conteúdo')).toBeInTheDocument()
})
