import React, { useRef } from 'react'
import { Paperclip, X } from 'lucide-react'
import { ATTACHMENT_ACCEPT } from '../services/transactionAttachments'

// Arquivos opcionais. Em séries, vinculados à primeira parcela.
export default function TransactionFilesField({
  files,
  savedCount,
  firstOfSeries,
  disabled,
  onSelect,
  onRemove,
}) {
  const inputRef = useRef(null)

  return (
    <section className="rounded-xl border border-[--border-default] bg-[--bg-subtle] p-3">
      <p className="flex items-center gap-2 text-xs font-bold text-[--text-primary]">
        <Paperclip size={15} className="text-[--text-brand]" aria-hidden="true" />
        Comprovantes (opcional)
      </p>
      <p className="mt-1 text-xs text-[--text-tertiary]">
        PDF, foto, planilha ou documento. Até 2 MB por arquivo e seis por transação.
        {firstOfSeries
          ? ' Em séries, os arquivos ficam vinculados à primeira parcela ou ocorrência.'
          : ''}
      </p>
      <label className="mt-2 flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-dashed border-[--border-strong] px-3 text-xs font-semibold text-[--text-brand] focus-within:ring-2 focus-within:ring-[--brand-500] hover:bg-[--bg-hover]">
        Selecionar arquivos
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          aria-label="Selecionar comprovantes da transação"
          className="sr-only"
          disabled={disabled}
          onChange={onSelect}
        />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label="Arquivos aguardando envio">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex min-w-0 items-center gap-2 text-xs text-[--text-secondary]"
            >
              <Paperclip size={12} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <button
                type="button"
                aria-label={`Remover ${file.name}`}
                disabled={disabled}
                onClick={() => {
                  onRemove(index)
                  inputRef.current?.focus()
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[--bg-hover]"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {savedCount > 0 && (
        <p className="mt-2 text-xs font-medium text-[--text-brand]">
          {savedCount} arquivo(s) já vinculado(s). Consulte ou remova pelo clipe na lista.
        </p>
      )}
    </section>
  )
}
