import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { getPrivacyStatus, recordLegalAcceptance } from '../services/privacyGateway'
import { LEGAL_VERSIONS } from '../content/legalVersions'
import { Button, Modal } from './ui'
import Working from './Working'
import { E2E_MODE } from '../e2e/runtime'

const ENFORCE_LEGAL_GATE = import.meta.env.VITE_ENFORCE_LEGAL_GATE === 'true'

const LegalAcceptanceModal = lazy(() => import('./LegalAcceptanceModal'))

const LegalGateLoader = () => (
  <div className="working pointer-events-none fixed bottom-28 right-4 z-50 lg:bottom-4 rounded-xl border border-[--border-default] bg-[--bg-surface] p-3 shadow-lg">
    <Working label="Conferindo os Termos" lines={1} />
  </div>
)

export default function LegalGate() {
  const [status, setStatus] = useState(E2E_MODE ? { requiresAcceptance: false } : null)
  const [loading, setLoading] = useState(!E2E_MODE)
  const [saving, setSaving] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')

  const loadStatus = useCallback(async () => {
    if (E2E_MODE) return

    setLoading(true)
    setError('')

    try {
      setStatus(await getPrivacyStatus())
    } catch (statusError) {
      console.error('[Meu Real] Consentimento jurídico:', statusError)
      setError(statusError?.message || 'Não foi possível validar os documentos jurídicos.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  const confirm = async () => {
    setSaving(true)
    setError('')

    try {
      await recordLegalAcceptance({
        accepted,
        termsVersion: LEGAL_VERSIONS.terms,
        privacyVersion: LEGAL_VERSIONS.privacy,
      })
      setStatus((current) => ({
        ...current,
        requiresAcceptance: false,
      }))
    } catch (acceptError) {
      setError(acceptError?.message || 'Não foi possível registrar a aceitação.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LegalGateLoader />

  if (error && ENFORCE_LEGAL_GATE) {
    return (
      <Modal
        isOpen
        onClose={() => {}}
        closeOnBackdrop={false}
        closeOnEscape={false}
        size="md"
        footer={
          <Button variant="primary" fullWidth icon={<RefreshCw size={15} />} onClick={loadStatus}>
            Tentar novamente
          </Button>
        }
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[--warning-bg] text-[--warning-text]">
            <AlertTriangle size={21} />
          </div>
          <div>
            <h2 className="text-lg font-black text-[--text-primary]">Verificação indisponível</h2>
            <p className="mt-2 text-sm leading-relaxed text-[--text-secondary]">
              Não foi possível confirmar a versão dos Termos e da Política de Privacidade. O acesso
              permanece protegido até a conexão ser restabelecida.
            </p>
          </div>
          <p className="rounded-xl border border-[--border-default] bg-[--bg-subtle] p-3 text-xs text-[--text-tertiary]">
            {error}
          </p>
        </div>
      </Modal>
    )
  }

  if (!status?.requiresAcceptance) return null

  return (
    <Suspense fallback={<LegalGateLoader />}>
      <LegalAcceptanceModal
        accepted={accepted}
        onAcceptedChange={setAccepted}
        saving={saving}
        error={error}
        onConfirm={confirm}
      />
    </Suspense>
  )
}
