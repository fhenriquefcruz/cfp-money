// Textos e aceite no mesmo arquivo: não há como aceitar antes de o documento carregar.
import React, { useState } from 'react'
import { FileCheck2, ShieldCheck } from 'lucide-react'
import LegalDocument from './LegalDocument'
import { Button, Modal } from './ui'

export default function LegalAcceptanceModal({
  accepted,
  onAcceptedChange,
  saving,
  error,
  onConfirm,
}) {
  const [tab, setTab] = useState('terms')

  return (
    <Modal
      isOpen
      onClose={() => {}}
      closeOnBackdrop={false}
      closeOnEscape={false}
      size="lg"
      footer={
        <Button
          variant="primary"
          fullWidth
          disabled={!accepted}
          loading={saving}
          loadingLabel="Registrando o seu aceite"
          icon={<FileCheck2 size={15} />}
          onClick={onConfirm}
        >
          Aceitar e entrar
        </Button>
      }
    >
      <div className="space-y-4">
        <header className="flex items-start gap-3">
          <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-[--brand-100] text-[--brand-600]">
            <ShieldCheck size={19} />
          </div>
          <div>
            <h2 className="text-lg font-black text-[--text-primary]">
              Transparência e privacidade
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
              Revise os documentos atuais para continuar usando o Meu Real.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`min-h-11 rounded-xl border px-3 text-xs font-black ${
              tab === 'terms'
                ? 'border-[--brand-500] bg-[--brand-50] text-[--brand-700]'
                : 'border-[--border-default] text-[--text-secondary]'
            }`}
          >
            Termos
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`min-h-11 rounded-xl border px-3 text-xs font-black ${
              tab === 'privacy'
                ? 'border-[--brand-500] bg-[--brand-50] text-[--brand-700]'
                : 'border-[--border-default] text-[--text-secondary]'
            }`}
          >
            Privacidade
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto rounded-2xl border border-[--border-default] p-3">
          <LegalDocument type={tab} compact />
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[--border-default] p-3">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => onAcceptedChange(event.target.checked)}
            className="mt-1 h-4 w-4 accent-[--brand-600]"
          />
          <span className="text-xs leading-relaxed text-[--text-secondary]">
            Li e aceito os Termos de Uso e a Política de Privacidade.
          </span>
        </label>

        {error && (
          <p className="rounded-xl border border-[--danger-border] bg-[--danger-bg] p-3 text-xs text-[--danger-text]">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
