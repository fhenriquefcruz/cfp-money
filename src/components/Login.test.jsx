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

  expect(screen.getByRole('heading', { name: 'Entre na sua conta' })).toBeInTheDocument()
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

test('troca imediatamente para criação de conta e avisa que é gratuito', async () => {
  renderLogin()

  fireEvent.click(screen.getByRole('button', { name: 'Criar conta', pressed: false }))

  expect(
    await screen.findByRole('heading', {
      name: 'Crie sua conta',
    }),
  ).toBeInTheDocument()
  expect(screen.getByText(/É gratuito/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Continuar' })).toBeInTheDocument()
})

test('mantém recuperação de senha fácil de localizar', async () => {
  renderLogin()

  fireEvent.click(screen.getByRole('button', { name: 'Esqueci a senha' }))

  expect(
    await screen.findByRole('heading', {
      name: 'Crie uma nova senha',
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

test('criar conta começa pelo e-mail, sugere a correção e só depois pede nome e senha', async () => {
  authMocks.register.mockResolvedValue({})
  renderLogin({ initialMode: 'register' })
  expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument()

  const email = screen.getByLabelText('E-mail')
  fireEvent.change(email, { target: { value: 'Ana' } })
  fireEvent.blur(email)
  expect(await screen.findByText(/Falta o @/)).toBeVisible()
  expect(email).toHaveAttribute('aria-invalid', 'true')

  fireEvent.change(email, { target: { value: ' Ana@Gmial.com ' } })
  expect(screen.queryByText(/Falta o @/)).not.toBeInTheDocument()
  fireEvent.blur(email)
  fireEvent.click(await screen.findByRole('button', { name: 'Você quis dizer ana@gmail.com?' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

  const password = screen.getByLabelText('Senha')
  fireEvent.change(password, { target: { value: '1234' } })
  expect(screen.getByText('Faltam 2 caracteres.')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Criar minha conta' }))
  expect(screen.getByText('Diga como podemos chamar você.')).toBeVisible()
  await waitFor(() => expect(screen.getByLabelText('Como podemos chamar você?')).toHaveFocus())
  expect(authMocks.register).not.toHaveBeenCalled()

  fireEvent.change(screen.getByLabelText('Como podemos chamar você?'), { target: { value: 'Ana' } })
  fireEvent.change(password, { target: { value: '123456' } })
  expect(screen.getByText('Tamanho certo')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Criar minha conta' }))
  await waitFor(() =>
    expect(authMocks.register).toHaveBeenCalledWith('ana@gmail.com', '123456', 'Ana'),
  )
})

test('entrar limpa o e-mail e não recusa senha antiga pelo tamanho', async () => {
  authMocks.loginEmail.mockResolvedValue({})
  renderLogin()
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: ' ANA@exemplo.com ' } })
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'abc' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar no Meu Real' }))
  await waitFor(() => expect(authMocks.loginEmail).toHaveBeenCalledWith('ana@exemplo.com', 'abc'))
})
