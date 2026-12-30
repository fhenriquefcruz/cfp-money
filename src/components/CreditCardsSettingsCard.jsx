import React, { useState } from 'react'
import { useCreditCards } from '../contexts/AppContext'
import CreditCardModal from './CreditCardModal'
import { Button, Modal } from './ui'
import { paymentDay } from '../domain/creditCards'

export default function CreditCardsSettingsCard() {
  const { creditCards, removeCreditCard, loading } = useCreditCards()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingCard, setEditingCard] = useState(null)
  const [deleteCard, setDeleteCard] = useState(null)
  const [saving, setSaving] = useState(false)

  const openNew = () => {
    setEditingCard(null)
    setModalOpen(true)
  }

  const openEdit = (card) => {
    setEditingCard(card)
    setModalOpen(true)
  }

  const confirmDelete = async () => {
    if (!deleteCard?.id) return
    setSaving(true)
    try {
      await removeCreditCard(deleteCard.id)
      setDeleteCard(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div>
        {loading ? (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-2xl bg-[--bg-hover]" />
            <div className="h-20 animate-pulse rounded-2xl bg-[--bg-hover]" />
          </div>
        ) : creditCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[--border-default] bg-[--bg-subtle] p-6 text-center">
            <p className="mt-2 text-sm font-bold text-[--text-primary]">Nenhum cartão cadastrado</p>
            <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
              Basta o nome. A cor do banco aparece sozinha.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {creditCards.map((card) => (
              <div
                key={card.id}
                className="flex items-center gap-3 rounded-2xl border border-[--border-default] bg-[--bg-surface] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-[--text-primary]">
                      {card.name}
                      {card.last4 ? ` •••• ${card.last4}` : ''}
                    </p>
                    {card.active === false && (
                      <span className="rounded-full bg-[--bg-hover] px-2 py-0.5 text-xs font-bold text-[--text-tertiary]">
                        Inativo
                      </span>
                    )}
                  </div>
                  {paymentDay(card) > 0 && (
                    <p className="mt-0.5 text-xs text-[--text-tertiary]">
                      Costuma pagar no dia {paymentDay(card)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(card)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-[--text-tertiary] hover:bg-[--bg-hover] hover:text-[--text-brand]"
                    aria-label={`Editar cartão ${card.name}`}
                  >
                    <span aria-hidden="true">✎</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteCard(card)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-[--text-tertiary] hover:bg-[--danger-bg] hover:text-[--danger-text]"
                    aria-label={`Excluir cartão ${card.name}`}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3">
          <Button
            variant="secondary"
            size="sm"
            icon={<span aria-hidden="true">+</span>}
            onClick={openNew}
          >
            Adicionar cartão
          </Button>
        </div>
      </div>

      <CreditCardModal
        isOpen={modalOpen}
        card={editingCard}
        onClose={() => {
          setModalOpen(false)
          setEditingCard(null)
        }}
      />

      <Modal
        isOpen={!!deleteCard}
        onClose={() => setDeleteCard(null)}
        title="Excluir cartão?"
        footer={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setDeleteCard(null)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button variant="danger" fullWidth onClick={confirmDelete} loading={saving}>
              Excluir
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[--text-secondary]">
          O cadastro de <strong>{deleteCard?.name}</strong> será removido. Transações anteriores que
          já possuem o nome e os dados desse cartão serão preservadas.
        </p>
      </Modal>
    </>
  )
}
