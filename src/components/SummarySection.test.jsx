import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { Target } from 'lucide-react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import SummarySection from './SummarySection'

const onScreen = (wide) => vi.stubGlobal('matchMedia', () => ({ matches: wide }))
const show = () =>
  render(
    <SummarySection id="metas" icon={Target} title="Metas" summary="33% do carro">
      <p>Detalhe</p>
    </SummarySection>,
  )

describe('SummarySection', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  test('no celular mostra só a resposta e abre com um toque', () => {
    onScreen(false)
    show()
    const button = screen.getByRole('button', { name: 'Metas 33% do carro' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument()

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Detalhe')).toBeVisible()
  })

  test('no computador começa aberto', () => {
    onScreen(true)
    show()
    expect(screen.getByText('Detalhe')).toBeVisible()
  })

  test('bloco de consulta rara começa fechado até no computador, com o aviso à vista', () => {
    onScreen(true)
    render(
      <SummarySection
        id="ajuda"
        icon={Target}
        title="Ajuda"
        summary="Dúvidas"
        notice="1 aviso"
        startClosed
      >
        <p>Detalhe</p>
      </SummarySection>,
    )
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument()
    expect(screen.getByText('1 aviso')).toBeVisible()
  })

  test('lembra a escolha da pessoa', () => {
    onScreen(true)
    const { unmount } = show()
    fireEvent.click(screen.getByRole('button'))
    unmount()
    show()
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument()
  })
})
