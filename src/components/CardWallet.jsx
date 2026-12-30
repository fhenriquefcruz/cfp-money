import React, { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { formatCurrency } from '../utils'
import WalletCard from './WalletCard'

const BEHIND = 3

const nameOf = (block) => block.invoice?.card.name || 'Outros cartões'

// Um cartão atrás do outro: o da frente mostra quanto falta pagar; tocar em outro o traz para a frente.
export default function CardWallet({ blocks, selectedId, mainId, onSelect }) {
  const [showAll, setShowAll] = useState(false)
  const reduceMotion = useReducedMotion()
  const frontRef = useRef(null)
  const movedRef = useRef(false)

  const front = blocks.find((block) => block.id === selectedId) || blocks[0]
  const behind = blocks.filter((block) => block !== front)
  const hidden = showAll ? 0 : Math.max(0, behind.length - BEHIND)

  // Ao trazer um cartão para a frente, o foco vai junto com ele.
  useEffect(() => {
    if (movedRef.current) frontRef.current?.focus({ preventScroll: true })
    movedRef.current = false
  }, [front?.id])

  if (!front) return null

  return (
    <section aria-label="Meus cartões" className="mx-auto w-full max-w-[400px]">
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mb-1 min-h-11 w-full rounded-xl text-xs font-bold text-[--text-brand] hover:bg-[--bg-hover]"
        >
          Mais {hidden} {hidden === 1 ? 'cartão' : 'cartões'}
        </button>
      )}
      <ul>
        {[...behind.slice(hidden), front].map((block) => {
          const selected = block === front
          return (
            <motion.li
              key={block.id}
              layout={reduceMotion ? false : 'position'}
              transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
              className={selected ? 'relative' : '-mb-5'}
            >
              <button
                ref={selected ? frontRef : undefined}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  movedRef.current = !selected
                  onSelect(block.id)
                }}
                className="block w-full rounded-[18px]"
              >
                <WalletCard
                  name={nameOf(block)}
                  last4={block.invoice?.card.last4}
                  main={block.id === mainId && blocks.length > 1}
                  compact={!selected}
                  footer={
                    <span>
                      <span className="block text-xs font-semibold">
                        {block.remaining > 0 ? 'Falta pagar' : 'Neste mês'}
                      </span>
                      <span className="block text-2xl font-black tabular-nums">
                        {block.remaining > 0 || block.total === 0
                          ? formatCurrency(block.remaining)
                          : 'Tudo pago'}
                      </span>
                    </span>
                  }
                />
              </button>
            </motion.li>
          )
        })}
      </ul>
    </section>
  )
}
