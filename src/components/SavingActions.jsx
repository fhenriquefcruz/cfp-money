import React from 'react'
import { Button } from './ui'

// Erro do envio e, se ele demorar, o aviso de que a janela já pode ser fechada.
export function SavingNote({ saving }) {
  const { error, wait } = saving
  if (wait) {
    return (
      <p role="status" className="text-sm text-[--text-secondary]">
        {wait === 'offline'
          ? 'A internet caiu no meio do envio.'
          : 'Está demorando mais que o normal.'}{' '}
        Pode fechar esta janela, mas não feche o app: avisamos quando terminar.
      </p>
    )
  }
  return error ? (
    <p role="alert" className="text-sm text-[--danger-text]">
      {error}
    </p>
  ) : null
}

export function CancelButton({ saving, ...props }) {
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={saving.close}
      disabled={saving.locked}
      {...props}
    >
      {saving.wait ? 'Fechar' : 'Cancelar'}
    </Button>
  )
}

// Rodapé das janelas que salvam: `children` é o botão principal.
export default function SavingActions({ saving, children }) {
  return (
    <>
      <SavingNote saving={saving} />
      <div className="flex flex-wrap justify-end gap-2">
        <CancelButton saving={saving} />
        {children}
      </div>
    </>
  )
}
