import React, { createContext, useContext, useEffect, useState } from 'react'
import {
  addAccount,
  archiveAccount,
  getAccounts,
  updateAccount,
} from '../repositories/appRepository'
import { normalizeAccountFields, sortAccounts } from '../domain/accounts'
import { E2E_MODE } from '../e2e/runtime'

const AccountsContext = createContext(null)
export const useAccounts = () => useContext(AccountsContext)

// Montado apenas na rota Contas, com key por UID para descartar estado de outra sessão.
export function AccountsProvider({ userId, children }) {
  const simulated = E2E_MODE && userId === 'e2e-user'
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(!simulated)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (simulated) return undefined
    let active = true
    setLoading(true)
    setError('')
    getAccounts(userId)
      .then((rows) => {
        if (active) setAccounts(rows)
      })
      .catch(() => {
        if (active)
          setError('Não foi possível carregar as contas. Verifique a conexão e tente novamente.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [userId, simulated, reload])

  async function create(input) {
    const fields = normalizeAccountFields(input)
    const account = simulated
      ? { ...fields, archived: false, id: `test-${crypto.randomUUID()}` }
      : await addAccount(userId, fields)
    setAccounts((current) => [...current, account])
  }

  async function edit(id, input) {
    const fields = normalizeAccountFields(input)
    if (!simulated) await updateAccount(userId, id, fields)
    setAccounts((current) =>
      current.map((account) => (account.id === id ? { ...account, ...fields } : account)),
    )
  }

  async function archive(id) {
    if (!simulated) await archiveAccount(userId, id)
    setAccounts((current) =>
      current.map((account) => (account.id === id ? { ...account, archived: true } : account)),
    )
  }

  return (
    <AccountsContext.Provider
      value={{
        accounts: sortAccounts(accounts),
        loading,
        error,
        retry: () => setReload((value) => value + 1),
        create,
        edit,
        archive,
      }}
    >
      {children}
    </AccountsContext.Provider>
  )
}
