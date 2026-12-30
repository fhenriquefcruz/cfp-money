import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { Button, Modal } from './ui'

describe('Modal', () => {
  test('expõe semântica de diálogo e fechamento acessível', () => {
    const onClose = vi.fn()
    render(
      <Modal isOpen onClose={onClose} title="Nova transação">
        <p>Conteúdo</p>
      </Modal>,
    )

    expect(screen.getByRole('dialog', { name: 'Nova transação' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fechar Nova transação' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  test('preserva o formulário quando o fechamento pelo fundo está desativado', () => {
    const onClose = vi.fn()
    render(
      <Modal
        isOpen
        onClose={onClose}
        title="Nova transação"
        closeOnBackdrop={false}
        closeOnEscape={false}
      >
        <input aria-label="Descrição" defaultValue="Rascunho" />
      </Modal>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Nova transação' })
    fireEvent.click(dialog.parentElement)
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Descrição' })).toHaveValue('Rascunho')
  })

  test('fecha com Esc mesmo quando o elemento com foco sai da tela', () => {
    const onClose = vi.fn()
    render(
      <Modal isOpen onClose={onClose} title="Nova transação">
        <p>Conteúdo</p>
      </Modal>,
    )

    document.activeElement.blur()
    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledOnce()
  })

  test('fecha com Esc antes de o foco chegar à janela', () => {
    const onClose = vi.fn()
    const modal = (isOpen) => (
      <>
        <button type="button">Abrir</button>
        <Modal isOpen={isOpen} onClose={onClose} title="Nova transação">
          <p>Conteúdo</p>
        </Modal>
      </>
    )
    const { rerender } = render(modal(false))
    screen.getByRole('button', { name: 'Abrir' }).focus()
    rerender(modal(true))
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledOnce()
  })
})

test('travar e destravar o Esc durante um envio não tira o foco do botão', async () => {
  const view = (saving) => (
    <Modal isOpen title="Nova conta" onClose={() => {}} closeOnEscape={!saving}>
      <Button loading={saving}>Salvar</Button>
    </Modal>
  )
  const { rerender } = render(view(false))
  await new Promise((resolve) => setTimeout(resolve, 10))
  const button = screen.getByRole('button', { name: 'Salvar' })
  button.focus()
  rerender(view(true))
  await new Promise((resolve) => setTimeout(resolve, 10))
  expect(button).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Fechar Nova conta' })).toBeDisabled()
  rerender(view(false))
  await new Promise((resolve) => setTimeout(resolve, 10))
  expect(button).toHaveFocus()
})
