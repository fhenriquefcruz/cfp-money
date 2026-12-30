import React, { useState } from 'react'
import {
  Home,
  Car,
  Plane,
  GraduationCap,
  Briefcase,
  Landmark,
  Target,
  Gem,
  Palette,
  Flame,
  Zap,
  Star,
  PartyPopper,
  Coins,
  TrendingUp,
} from 'lucide-react'

const GOAL_ICONS = [
  { value: '🏠', label: 'Casa', Icon: Home },
  { value: '🚗', label: 'Carro', Icon: Car },
  { value: '✈️', label: 'Viagem', Icon: Plane },
  { value: '🎓', label: 'Estudos', Icon: GraduationCap },
  { value: '💼', label: 'Trabalho', Icon: Briefcase },
  { value: '🏦', label: 'Banco', Icon: Landmark },
  { value: '🎯', label: 'Alvo', Icon: Target },
  { value: '💎', label: 'Conquista', Icon: Gem },
  { value: '🌈', label: 'Sonho', Icon: Palette },
  { value: '🔥', label: 'Prioridade', Icon: Flame },
  { value: '⚡', label: 'Energia', Icon: Zap },
  { value: '🌟', label: 'Destaque', Icon: Star },
  { value: '🎉', label: 'Celebração', Icon: PartyPopper },
  { value: '💰', label: 'Dinheiro', Icon: Coins },
  { value: '📈', label: 'Crescimento', Icon: TrendingUp },
]

export function GoalIcon({ value, size = 20 }) {
  const Icon = GOAL_ICONS.find((item) => item.value === value)?.Icon || Target
  return <Icon size={size} aria-hidden="true" strokeWidth={1.8} />
}

// O alvo já vem escolhido; os outros ícones aparecem quando a pessoa pede.
export default function GoalIconField({ value: chosen, onChange }) {
  const [choosing, setChoosing] = useState(false)
  if (!choosing)
    return (
      <button
        type="button"
        onClick={() => setChoosing(true)}
        className="block min-h-11 text-sm font-bold text-[--text-brand] hover:underline"
      >
        Escolher ícone
      </button>
    )
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-[--text-secondary]">Ícone</legend>
      <div className="flex flex-wrap gap-2">
        {GOAL_ICONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            autoFocus={chosen === value}
            onClick={() => onChange(value)}
            aria-label={label}
            aria-pressed={chosen === value}
            className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all ${
              chosen === value
                ? 'border-[--brand-500] bg-[--brand-50]'
                : 'border-[--border-default] hover:bg-[--bg-hover]'
            }`}
          >
            <Icon size={20} aria-hidden="true" strokeWidth={1.8} />
          </button>
        ))}
      </div>
    </fieldset>
  )
}
