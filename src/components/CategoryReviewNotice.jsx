import React from 'react'
import { Link } from 'react-router-dom'

const LINK =
  'inline-flex min-h-11 items-center text-xs font-bold text-[--warning-text] underline decoration-[--warning-border] underline-offset-4 hover:decoration-current'

// Uma linha de texto, sem faixa: diz quantos faltam conferir e leva até eles.
export default function CategoryReviewNotice({
  summary,
  onReview,
  reviewActive = false,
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

  if (!onReview) {
    return (
      <Link to={to} className={LINK}>
        {message}
      </Link>
    )
  }

  return (
    <p className="text-center">
      <button type="button" onClick={onReview} aria-pressed={reviewActive} className={LINK}>
        {reviewActive ? 'Mostrar todos os lançamentos' : `${message}, em todos os meses`}
      </button>
    </p>
  )
}
