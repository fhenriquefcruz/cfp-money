import React from 'react'
import { networkName } from '../domain/cardNetwork'

// A bandeira na cor da tinta do cartão, para ler bem sobre qualquer banco.
export default function NetworkMark({ network }) {
  const name = networkName(network)
  if (!name) return null
  if (network === 'mastercard') {
    return (
      <svg
        role="img"
        aria-label={name}
        viewBox="0 0 40 24"
        fill="currentColor"
        className="h-5 w-auto shrink-0"
      >
        <circle cx="12" cy="12" r="12" fillOpacity=".95" />
        <circle cx="28" cy="12" r="12" fillOpacity=".5" />
      </svg>
    )
  }
  if (network === 'visa') {
    return <span className="shrink-0 text-base font-black uppercase italic leading-5">{name}</span>
  }
  return <span className="shrink-0 text-sm font-extrabold leading-5">{name}</span>
}
