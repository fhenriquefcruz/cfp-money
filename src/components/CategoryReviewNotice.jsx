import React from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function CategoryReviewNotice({
  summary,
  onReview,
  reviewActive = false,
  compact = false,
  to = '/transactions?review=categories&scope=all',
}) {
  const missing = Number(summary?.missingCategory) || 0
  const suspected = Number(summary?.suspectedCategory) || 0
  if (!missing && !suspected) return null

  const message = [
    missing && `${missing} ${missing === 1 ? 'lançamento' : 'lançamentos'} sem categoria`,
    suspected && `${suspected} ${suspected === 1 ? 'categoria' : 'categorias'} para conferir`,
  ]
    .filter(Boolean)
    .join(' e ')

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-xl border border-[--warning-border] bg-[--warning-bg] px-3 py-2 ${compact ? 'mb-3' : ''}`}
    >
      <p className="min-w-0 flex-1 text-xs font-bold text-[--warning-text]">{message}</p>
      {onReview ? (
        <button
          type="button"
          onClick={onReview}
          aria-pressed={reviewActive}
          className="min-h-10 rounded-xl border border-[--warning-border] px-3 text-xs font-bold text-[--warning-text] hover:bg-[--bg-hover]"
        >
          {reviewActive ? 'Mostrar todas' : 'Revisar agora'}
        </button>
      ) : (
        <Link
          to={to}
          className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[--warning-border] px-3 text-xs font-bold text-[--warning-text] hover:bg-[--bg-hover]"
        >
          Revisar agora <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}
