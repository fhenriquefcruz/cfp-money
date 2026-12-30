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
  const extra = behind.length - BEHIND
  // De trás para a frente: logo atrás do cartão da frente fica o mais importante.
  const stack = (showAll ? behind : behind.slice(0, BEHIND)).reverse()

  // Ao trazer um cartão para a frente, o foco vai junto com ele.
  useEffect(() => {
    if (movedRef.current) frontRef.current?.focus({ preventScroll: true })
    movedRef.current = false
  }, [front?.id])

  if (!front) return null

  return (
    <section aria-label="Meus cartões" className="mx-auto w-full max-w-[400px]">
      {extra > 0 && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((current) => !current)}
          className="mb-1 min-h-11 w-full rounded-xl text-xs font-bold text-[--text-brand] hover:bg-[--bg-hover]"
        >
          {showAll ? 'Mostrar menos' : `Mais ${extra} ${extra === 1 ? 'cartão' : 'cartões'}`}
        </button>
      )}
      <ul>
        {[...stack, front].map((block) => {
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
                className="block w-full rounded-[18px] [&:focus-visible>span]:ring-[3px] [&:focus-visible>span]:ring-inset [&:focus-visible>span]:ring-current"
              >
                <WalletCard
                  name={nameOf(block)}
                  last4={block.invoice?.card.last4}
                  network={block.invoice?.card.network}
                  main={block.id === mainId}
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
