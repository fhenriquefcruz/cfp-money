import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import Onboarding from './Onboarding'
import LegalGate from './LegalGate'
import { LEGAL_VERSIONS } from '../content/legalVersions'

const gateway = vi.hoisted(() => ({ getPrivacyStatus: vi.fn(), recordLegalAcceptance: vi.fn() }))
vi.mock('../services/privacyGateway', () => gateway)
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }))

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('Onboarding', () => {
  const open = () =>
    render(
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>,
    )

  it('mostra o tour no primeiro acesso e registra o encerramento', async () => {
    open()
    expect(await screen.findByText('Bem-vindo ao Meu Real!')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Próximo/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Pular tour' }))
    await waitFor(() => expect(screen.queryByText('Pular tour')).not.toBeInTheDocument())
    expect(localStorage.getItem('cfp_onboarding_done_u1')).toBe('1')
  })

  it('não aparece para quem já concluiu', () => {
    localStorage.setItem('cfp_onboarding_done_u1', '1')
    expect(open().container).toBeEmptyDOMElement()
  })
})

describe('LegalGate', () => {
  it('só permite aceitar com o documento na tela e registra as versões atuais', async () => {
    gateway.getPrivacyStatus.mockResolvedValue({ requiresAcceptance: true })
    gateway.recordLegalAcceptance.mockResolvedValue({})
    render(<LegalGate />)

    const accept = await screen.findByRole('button', { name: 'Aceitar e entrar' })
    expect(screen.getByText(/Fornecedor e objeto/)).toBeInTheDocument()
    expect(accept).toBeDisabled()

    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(accept)
    await waitFor(() => expect(screen.queryByText('Aceitar e entrar')).not.toBeInTheDocument())
    expect(gateway.recordLegalAcceptance).toHaveBeenCalledWith({
      accepted: true,
      termsVersion: LEGAL_VERSIONS.terms,
      privacyVersion: LEGAL_VERSIONS.privacy,
    })
  })

  it('não bloqueia quem já aceitou', async () => {
    gateway.getPrivacyStatus.mockResolvedValue({ requiresAcceptance: false })
    const { container } = render(<LegalGate />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
