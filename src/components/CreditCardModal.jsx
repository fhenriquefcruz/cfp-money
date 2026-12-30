import React, { useState } from 'react'
import { useCreditCards } from '../contexts/AppContext'
import CreditCardForm from './CreditCardForm'
import { Modal } from './ui'

export const SAVE_ERROR = 'Não foi possível salvar o cartão. Confira a internet e tente de novo.'

// `card` vazio cadastra um cartão novo; com cartão, edita.
export default function CreditCardModal({ isOpen, card, onClose }) {
  const { createCreditCard, editCreditCard } = useCreditCards()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const close = () => {
    setError('')
    onClose()
  }

  const save = async (data) => {
    setSaving(true)
    setError('')
    try {
      await (card ? editCreditCard(card.id, data) : createCreditCard(data))
      close()
    } catch {
      setError(SAVE_ERROR)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={card ? 'Editar cartão' : 'Cadastrar cartão'}
      closeOnBackdrop={false}
    >
      <CreditCardForm
        key={card?.id || 'novo'}
        card={card}
        onSave={save}
        onCancel={close}
        saving={saving}
        error={error}
      />
    </Modal>
  )
}
