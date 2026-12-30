import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  addCreditCard,
  deleteCreditCard,
  getCreditCards,
  updateCreditCard,
} from '../repositories/appRepository'
import { orderCards } from '../domain/cardWallet'
import { createE2EAppState } from '../e2e/fixtures'
import { E2E_MODE } from '../e2e/runtime'
import { useNotifications } from './AppContext'

const CreditCardsContext = createContext({ creditCards: [], loading: true })
export const useCreditCards = () => useContext(CreditCardsContext)

export const CreditCardsProvider = ({ children, userId }) => {
  const { showNotification } = useNotifications()
  const [creditCards, setCreditCards] = useState(() =>
    E2E_MODE ? createE2EAppState().creditCards : null,
  )

  useEffect(() => {
    if (E2E_MODE) return undefined
    if (!userId) {
      setCreditCards([])
      return undefined
    }

    setCreditCards(null)
    getCreditCards(userId)
      .then(setCreditCards)
      .catch((error) => {
        console.error('[Meu Real] cartões:', error)
        setCreditCards([])
      })

    return undefined
  }, [userId])

  const mutateCreditCard = async (action, message, type, e2eMutation) => {
    if (!userId) return undefined
    try {
      if (E2E_MODE) {
        const id = `e2e-card-${Date.now()}`
        setCreditCards((list) => e2eMutation(list ?? [], id))
        showNotification(message, type)
        return id
      }
      const result = await action()
      setCreditCards(await getCreditCards(userId))
      showNotification(message, type)
      return result
    } catch (error) {
      showNotification('Erro no cartão.', 'error')
      throw error
    }
  }

  const ordered = useMemo(() => orderCards(creditCards ?? []), [creditCards])

  return (
    <CreditCardsContext.Provider
      value={{
        creditCards: ordered,
        loading: creditCards === null,
        createCreditCard: (data) =>
          mutateCreditCard(
            () => addCreditCard(userId, data),
            'Cartão cadastrado!',
            undefined,
            (list, id) => [...list, { ...data, id, createdAt: new Date().toISOString() }],
          ),
        editCreditCard: (id, data) =>
          mutateCreditCard(
            () => updateCreditCard(userId, id, data),
            'Cartão salvo!',
            undefined,
            (list) => list.map((card) => (card.id === id ? { ...card, ...data, id } : card)),
          ),
        removeCreditCard: (id) =>
          mutateCreditCard(
            () => deleteCreditCard(userId, id),
            'Cartão removido.',
            'info',
            (list) => list.filter((card) => card.id !== id),
          ),
      }}
    >
      {children}
    </CreditCardsContext.Provider>
  )
}
