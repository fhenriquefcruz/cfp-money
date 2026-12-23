import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import Login from './Login'

const authMocks = vi.hoisted(() => ({
  loginEmail: vi.fn(),
  loginGoogle: vi.fn(),
  register: vi.fn(),
  forgotPassword: vi.fn(),
  clearError: vi.fn(),
}))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    ...authMocks,
    error: '',
  }),
}))

vi.mock('./ThemeToggle', () => ({
  default: () => <button type="button">Alternar tema</button>,
}))

beforeEach(() => {
  Object.values(authMocks).forEach((mock) => mock.mockClear())
})

function renderLogin(props = {}) {
  return render(
    <MemoryRouter>
      <Login {...props} />
    </MemoryRouter>,
  )
}

test('apresenta uma entrada clara e orientada ao produto', () => {
  renderLogin()

  expect(screen.getByRole('heading', { name: 'Continue com clareza.' })).toBeInTheDocument()
  expect(
    screen.getByRole('heading', {
      // \s* entre trechos vizinhos: o jsdom 27 junta o texto deles sem espaço no nome acessível.
      name: /^Seu dinheiro,\s*mais legível\.\s*Suas decisões,\s*mais inteligentes\.$/,
    }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Entrar no Meu Real' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Continuar com Google' })).toBeInTheDocument()
  expect(screen.getByText(/não movimenta dinheiro/i)).toBeInTheDocument()
})

test('troca imediatamente para criação de conta e mostra o Premium', async () => {
  renderLogin()

  fireEvent.click(screen.getByRole('button', { name: 'Criar conta', pressed: false }))

  expect(
    await screen.findByRole('heading', {
      name: 'Comece simples. Evolua com inteligência.',
    }),
  ).toBeInTheDocument()
  expect(screen.getByText('Premium por 7 dias')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Criar minha conta' })).toBeInTheDocument()
})

test('mantém recuperação de senha fácil de localizar', async () => {
  renderLogin()

  fireEvent.click(screen.getByRole('button', { name: 'Esqueci a senha' }))

  expect(
    await screen.findByRole('heading', {
      name: 'Vamos recuperar seu acesso.',
    }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Enviar link de recuperação' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Voltar para o acesso' })).toBeInTheDocument()
})

test('aciona o login Google sem submeter o formulário de senha', async () => {
  authMocks.loginGoogle.mockResolvedValue({})

  renderLogin()

  fireEvent.click(screen.getByRole('button', { name: 'Continuar com Google' }))

  await waitFor(() => {
    expect(authMocks.loginGoogle).toHaveBeenCalledTimes(1)
  })
  expect(authMocks.loginEmail).not.toHaveBeenCalled()
})
