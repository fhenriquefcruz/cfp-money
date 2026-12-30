import React from 'react'
import {
  BookIcon,
  BoxIcon,
  CarIcon,
  CardIcon,
  FoodIcon,
  GiftIcon,
  HealthIcon,
  HouseIcon,
  LaptopIcon,
  LeisureIcon,
  PlaneIcon,
  ShirtIcon,
  ShoppingIcon,
  UnknownIcon,
  WalletIcon,
  WorkIcon,
} from './icons'

export const CATEGORY_ICON_OPTIONS = [
  { id: 'utensils', label: 'Alimentação', icon: FoodIcon },
  { id: 'car', label: 'Transporte', icon: CarIcon },
  { id: 'house', label: 'Moradia', icon: HouseIcon },
  { id: 'heart', label: 'Saúde', icon: HealthIcon },
  { id: 'book', label: 'Educação', icon: BookIcon },
  { id: 'clapperboard', label: 'Lazer', icon: LeisureIcon },
  { id: 'shirt', label: 'Vestuário', icon: ShirtIcon },
  { id: 'laptop', label: 'Tecnologia', icon: LaptopIcon },
  { id: 'shopping', label: 'Compras', icon: ShoppingIcon },
  { id: 'plane', label: 'Viagens', icon: PlaneIcon },
  { id: 'gift', label: 'Presentes', icon: GiftIcon },
  { id: 'briefcase', label: 'Trabalho', icon: WorkIcon },
  { id: 'wallet', label: 'Finanças', icon: WalletIcon },
  { id: 'credit-card', label: 'Cartões', icon: CardIcon },
  { id: 'package', label: 'Outros', icon: BoxIcon },
]

const ICONS_BY_ID = Object.fromEntries(CATEGORY_ICON_OPTIONS.map(({ id, icon }) => [id, icon]))

function inferIcon(name = '') {
  const normalized = String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (/aliment|comida|restaurante|mercado/.test(normalized)) return FoodIcon
  if (/transport|carro|combust|mobilidade/.test(normalized)) return CarIcon
  if (/casa|moradia|aluguel|habitac/.test(normalized)) return HouseIcon
  if (/saude|medic|farmac|hospital/.test(normalized)) return HealthIcon
  if (/educa|estudo|curso|livro/.test(normalized)) return BookIcon
  if (/lazer|cinema|entreten|jogo/.test(normalized)) return LeisureIcon
  if (/roupa|vestuar|moda/.test(normalized)) return ShirtIcon
  if (/tecnolog|comput|eletron/.test(normalized)) return LaptopIcon
  if (/compra/.test(normalized)) return ShoppingIcon
  if (/viagem|passagem/.test(normalized)) return PlaneIcon
  if (/salario|trabalho|emprego/.test(normalized)) return WorkIcon
  if (/reserva|invest|poupan|finan/.test(normalized)) return WalletIcon
  if (/cartao|fatura/.test(normalized)) return CardIcon
  if (/outros|sem categoria/.test(normalized)) return UnknownIcon
  return BoxIcon
}

export default function CategoryIcon({ category, name, icon, size = 18, className = '' }) {
  const Icon = ICONS_BY_ID[icon || category?.icon] || inferIcon(name || category?.name)
  return <Icon size={size} className={className} aria-hidden="true" />
}
