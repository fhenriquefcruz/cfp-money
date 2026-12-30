import React from 'react'

// Família própria do Meu Real: grade de 24, corpo translúcido deslocado, contorno e um detalhe
// cheio. O canto superior direito cortado é a assinatura. Setas, fechar e visto seguem no lucide.
const sheet = (x, y, width, height) =>
  `M${x + 3} ${y}h${width - 5.5}l2.5 2.5v${height - 5.5}a3 3 0 0 1-3 3h-${width - 6}a3 3 0 0 1-3-3v-${height - 6}a3 3 0 0 1 3-3z`
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`

const icon = (body, line, detail = '') => {
  const Icon = ({ size = 24, className = '', strokeWidth = 1.75, ...props }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path
        d={body}
        fill="currentColor"
        stroke="none"
        opacity=".24"
        transform="translate(1.5 1.5)"
      />
      <path d={line} />
      {detail && <path d={detail} fill="currentColor" stroke="none" />}
    </svg>
  )
  return Icon
}

const HOME = 'M4 10.5 12 4l8 6.5V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z'
const HEART = 'M12 20S4 15.2 4 9.4A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.4C20 15.2 12 20 12 20z'
const PLANE =
  'M12 3.5c1 0 1.6 1 1.6 2.4V9l6.4 4v2l-6.4-1.8V17l2 1.6V20L12 19l-3.6 1v-1.4l2-1.6v-3.8L4 15v-2l6.4-4V5.9c0-1.4.6-2.4 1.6-2.4z'
const SHIELD = 'M12 3.5 19 6v6c0 4.2-2.9 7-7 8.5C7.9 19 5 16.2 5 12V6z'
const TAG = 'M4 6.5A2.5 2.5 0 0 1 6.5 4H12l8 8-7.5 8L4 12z'
const BAG = 'M5.5 8h13l1 9.2A2.5 2.5 0 0 1 17 20H7a2.5 2.5 0 0 1-2.5-2.8z'
const RECEIPT = 'M6 3.5h9.5L18 6v14.5l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z'
const CAR = 'M4 13l2-5a2 2 0 0 1 1.9-1.3h7.6L18 8.5l2 4.5v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z'
const CASE_HANDLE = 'M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2'

export const HomeIcon = icon(HOME, HOME, 'M10 20v-4.5a2 2 0 0 1 4 0V20z')
export const TransactionsIcon = icon(
  sheet(4, 4, 15, 15),
  'M4 8.2h12.5M13 4.7l3.5 3.5L13 11.7M20 15.8H7.5M11 12.3l-3.5 3.5 3.5 3.5',
  dot(20, 8.2, 1.4) + dot(4, 15.8, 1.4),
)
export const BankIcon = icon(
  'M5 9.5h14V19H5z',
  'M4 9.5 12 4l8 5.5zM6.5 12.5v4.5M12 12.5v4.5M17.5 12.5v4.5M4 20h16',
  dot(12, 7.4, 1.3),
)
export const BudgetIcon = icon(
  dot(11, 13, 7.5),
  'M10.5 5.5a7.5 7.5 0 1 0 8 8h-8z',
  'M13.5 3a7.5 7.5 0 0 1 7.5 7.5h-7.5z',
)
export const GoalIcon = icon(
  dot(11, 13, 7.5),
  `M17.2 9A7.5 7.5 0 1 1 14 6.2M11 13l6-6M17 7V4l3-.5M17 7h3l.5-3`,
  dot(11, 13, 2.3),
)
export const SavingsIcon = icon(
  'M5 12.5h14V17a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z',
  'M8 3.8h8M7.5 7h9A2.5 2.5 0 0 1 19 9.5V17a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9.5A2.5 2.5 0 0 1 7.5 7z',
  dot(12, 13.5, 2.6),
)
export const InvestmentIcon = icon(
  'M5 15h3.5v5H5zM10.5 13H14v7h-3.5zM16 10h3.5v10H16z',
  'M4.5 13 9 8.5l3.5 3L19 5M15 4.5h4.5V9M4 20h16',
  dot(4.8, 12.8, 1.6),
)
export const ReportIcon = icon(
  sheet(5, 3.5, 14, 17),
  sheet(5, 3.5, 14, 17),
  'M8 12.5h2V17H8zM11 9.5h2V17h-2zM14 11h2v6h-2z',
)
export const TagIcon = icon(TAG, TAG, dot(8.5, 8.5, 1.7))
export const UserIcon = icon(
  'M4.5 20a7.5 6.5 0 0 1 15 0z',
  `${dot(12, 8, 4)}M4.5 20a7.5 6.5 0 0 1 15 0`,
  dot(18.5, 5, 1.4),
)
export const ShieldIcon = icon(SHIELD, `${SHIELD}M9 12l2.2 2.2L15 10`)
export const SearchIcon = icon(
  dot(10.5, 10.5, 6.5),
  `${dot(10.5, 10.5, 6.5)}M15.5 15.5 20 20`,
  dot(8.7, 8.7, 1.4),
)
export const ReceiptIcon = icon(RECEIPT, `${RECEIPT}M9.5 13.5h5`, 'M9 7.5h6V10H9z')

export const FoodIcon = icon(
  dot(11, 12, 7),
  'M7 4v16M4.5 4v4A2.5 2.5 0 0 0 7 10.5 2.5 2.5 0 0 0 9.5 8V4M17 20V4',
  'M17.5 3.5c-2.3.6-3.8 3-3.8 6.5v4h3.8z',
)
export const CarIcon = icon(CAR, `${CAR}M4.5 12.5h15`, dot(8, 17.2, 2.2) + dot(16, 17.2, 2.2))
export const HouseIcon = icon(
  'M6 9.5 12 5l6 4.5V20H6z',
  'M3.5 11 12 4l8.5 7M6 9.5V17a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V9.5',
  'M10.3 12h3.4v3.5h-3.4z',
)
export const HealthIcon = icon(
  HEART,
  HEART,
  'M10.9 9h2.2v2.2h2.2v2.2h-2.2v2.2h-2.2v-2.2H8.7v-2.2h2.2z',
)
export const BookIcon = icon(
  'M4 5c3.3 0 6 .3 8 2v13c-2-1.7-4.7-2-8-2z',
  'M12 7c-2-1.7-4.7-2-8-2v13c3.3 0 6 .3 8 2 2-1.7 4.7-2 8-2V5c-3.3 0-6 .3-8 2zM12 7v13',
  'M14.8 5.3l3-.4v6.3l-1.5-1.2-1.5 1.4z',
)
export const LeisureIcon = icon(
  'M4 9.5h16V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z',
  'M4 9.5h16V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM4 9.5 4.5 6l14-2.5L19.5 6.5 4 9.5M9 5.2l1.5 3M14 4.3l1.5 3',
  'M10.3 12v5.2l4.7-2.6z',
)
export const ShirtIcon = icon(
  'M7.5 10h9v10h-9z',
  'M9 4 3.5 7l2 4 2-1v10h9V10l2 1 2-4L15 4a3 3 0 0 1-6 0z',
  'M12.5 12H15v3h-2.5z',
)
export const LaptopIcon = icon(
  sheet(5, 4.5, 14, 11),
  `${sheet(5, 4.5, 14, 11)}M3 19.5h18`,
  'M10 7.5l5 2-2.1.9-.9 2.1z',
)
export const ShoppingIcon = icon(
  BAG,
  `${BAG}M9 11V7a3 3 0 0 1 6 0v4`,
  dot(9, 11.5, 1.4) + dot(15, 11.5, 1.4),
)
export const PlaneIcon = icon(PLANE, PLANE, dot(12, 7, 1.3))
export const GiftIcon = icon(
  'M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z',
  'M5 11.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5M4 7.8h16v3.7H4zM12 7.8C10 3.5 6.3 3.8 7 6.3c.3 1.2 2.6 1.5 5 1.5 2.4 0 4.7-.3 5-1.5.7-2.5-3-2.8-5 1.5z',
  'M10.8 11.5h2.4V20h-2.4z',
)
export const WorkIcon = icon(
  sheet(4, 8, 16, 12),
  `${sheet(4, 8, 16, 12)}${CASE_HANDLE}M4 13.5h16`,
  'M10.3 12h3.4v3.4h-3.4z',
)
export const WalletIcon = icon(
  'M4 8h13a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z',
  'M17 8V6.5L15.5 4.5H7A3 3 0 0 0 4 7.5 2 2 0 0 0 5 8h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7.5',
  dot(16, 14, 1.7),
)
export const CardIcon = icon(
  sheet(3.5, 5.5, 17, 13),
  `${sheet(3.5, 5.5, 17, 13)}M7 15.3h4`,
  'M3.5 9h17v2.7h-17z',
)
export const BoxIcon = icon(
  'M4 8l8 4 8-4v8l-8 4-8-4z',
  'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  'M8.2 5.9l2-1 7.6 3.8v2.9l-2 1V9.7z',
)
export const UnknownIcon = icon(
  dot(12, 12, 8),
  `${dot(12, 12, 8)}M9.7 9.7a2.3 2.3 0 1 1 3.5 2c-.8.5-1.2.9-1.2 1.7`,
  dot(12, 16.3, 1.3),
)
