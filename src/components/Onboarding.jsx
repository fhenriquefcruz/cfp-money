// src/components/Onboarding.jsx — decide se o tour do primeiro acesso aparece
import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

const OnboardingTour = lazy(() => import('./OnboardingTour'))
const STORAGE_KEY = (uid) => `cfp_onboarding_done_${uid}`

export default function Onboarding() {
  const { user } = useAuth()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!user?.uid) return
    const done = localStorage.getItem(STORAGE_KEY(user.uid))
    if (!done) setVisible(true)
  }, [user?.uid])

  const finish = useCallback(() => {
    localStorage.setItem(STORAGE_KEY(user.uid), '1')
    setVisible(false)
  }, [user?.uid])

  if (!visible) return null

  return (
    <Suspense fallback={null}>
      <OnboardingTour onFinish={finish} />
    </Suspense>
  )
}
