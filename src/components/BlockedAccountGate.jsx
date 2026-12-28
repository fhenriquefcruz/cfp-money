import React, { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { doc, onSnapshot } from 'firebase/firestore'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { E2E_MODE } from '../e2e/runtime'
import { db } from '../services/firebase'

// Conta bloqueada pelo administrador: só o Perfil continua aberto, para a pessoa falar com o
// suporte, copiar os dados ou pedir a exclusão.
export default function BlockedAccountGate({ children }) {
  const { user, isAdmin } = useAuth()
  const { pathname } = useLocation()
  const [blocked, setBlocked] = useState(false)
  const uid = isAdmin || E2E_MODE ? '' : user?.uid

  useEffect(() => {
    setBlocked(false)
    if (!uid) return undefined
    return onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => setBlocked(snapshot.data()?.blocked === true),
      (error) => console.error('[Meu Real] Não foi possível conferir a conta:', error),
    )
  }, [uid])

  if (!blocked || pathname === '/profile') return children

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 text-center">
      <Lock size={32} aria-hidden="true" className="text-[--text-tertiary]" />
      <h1 className="text-xl font-black text-[--text-primary]">Sua conta está bloqueada</h1>
      <p className="text-sm text-[--text-secondary]">
        Seus lançamentos continuam guardados. No Perfil você pode falar com o suporte e copiar seus
        dados.
      </p>
      <Link
        to="/profile"
        className="inline-flex min-h-11 items-center rounded-xl bg-[--brand-600] px-5 text-sm font-bold text-[--on-primary]"
      >
        Abrir Perfil
      </Link>
    </div>
  )
}
