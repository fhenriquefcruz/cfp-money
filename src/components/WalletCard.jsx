import React from 'react'
import { clsx } from 'clsx'
import { cardBrand } from '../domain/cardWallet'
import { networkName } from '../domain/cardNetwork'

const DARK_INK = new Set(['inter', 'bb'])

// Roseta de linhas finas, como a das cédulas: elipses iguais giradas em volta do mesmo centro.
// O nome define quantas são e a abertura delas, então cada cartão tem o próprio desenho.
function Rosette({ name }) {
  const seed = [...name].reduce((total, letter) => total + letter.codePointAt(0), 0)
  const petals = 14 + (seed % 5) * 2
  const opening = 34 + (seed % 7) * 8
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 252"
      preserveAspectRatio="xMaxYMin slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      fill="none"
      stroke="currentColor"
      strokeOpacity=".2"
    >
      {Array.from({ length: petals }, (_, index) => (
        <ellipse
          key={index}
          cx="318"
          cy="126"
          rx="150"
          ry={opening}
          transform={`rotate(${(180 / petals) * index} 318 126)`}
        />
      ))}
    </svg>
  )
}

// O cartão de plástico: a cor vem do nome, o contorno separa cartões parecidos.
export default function WalletCard({
  name,
  last4,
  network,
  main,
  compact,
  preview,
  footer,
  className,
}) {
  const brand = cardBrand(name)
  return (
    <span
      data-brand={brand}
      className={clsx(
        'relative isolate flex w-full flex-col justify-between overflow-hidden rounded-[18px] border border-white/25 bg-gradient-to-br from-white/[.08] via-transparent to-black/20 px-5 text-left shadow-lg',
        compact ? 'h-16 pt-2.5' : 'aspect-[1.586] py-5',
        DARK_INK.has(brand) ? 'text-[--card-ink]' : 'text-white',
        className,
      )}
      style={{ backgroundColor: `var(--card-${brand})` }}
    >
      {!compact && <Rosette name={name} />}
      <span
        className={clsx(
          'relative flex min-w-0',
          compact ? 'items-center gap-3' : 'items-start justify-between gap-3',
        )}
      >
        <span
          className={clsx(
            'flex min-w-0 flex-1',
            compact ? 'items-center justify-between gap-3' : 'flex-col gap-1',
          )}
        >
          <span
            className={clsx(
              'min-w-0 font-extrabold tracking-tight',
              preview ? 'line-clamp-2 break-words text-base leading-tight' : 'truncate',
              !preview && (compact ? 'text-sm' : 'text-xl'),
            )}
          >
            {name}
          </span>
          {last4 && (
            <span className="shrink-0 text-sm font-semibold tabular-nums tracking-wider">
              <span aria-hidden="true">•• </span>
              <span className="sr-only">final </span>
              {last4}
            </span>
          )}
        </span>
      </span>
      {!compact && (
        <span className="relative flex items-end justify-between gap-3">
          {footer}
          <span className="ml-auto flex shrink-0 flex-col items-end gap-1.5">
            {main && (
              <span
                className="shrink-0 rounded-full border border-current px-2.5 py-0.5 text-xs font-bold"
                style={{ backgroundColor: `var(--card-${brand})` }}
              >
                Principal
              </span>
            )}
            {network && (
              <span className="text-sm font-extrabold leading-5">
                <span className="sr-only">{networkName(network)}</span>
                <span aria-hidden="true">{network === 'amex' ? 'Amex' : networkName(network)}</span>
              </span>
            )}
          </span>
        </span>
      )}
    </span>
  )
}
