import React, { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { TrendingUp, LogOut, Menu, X, Search } from 'lucide-react'
import {
  BankIcon,
  BudgetIcon,
  GoalIcon,
  HomeIcon,
  InvestmentIcon,
  ReportIcon,
  SavingsIcon,
  ShieldIcon,
  TagIcon,
  TransactionsIcon,
  UserIcon,
} from './icons'
import { useAuth } from '../contexts/AuthContext'
import { useAccounts } from '../contexts/AccountsContext'
import { useCategories, useCreditCards, useGoals, useTransactions } from '../contexts/AppContext'
import { Button } from './ui'
import ThemeToggle from './ThemeToggle'
import TopNavigation from './TopNavigation'
import { clsx } from 'clsx'

const GlobalSearchPalette = React.lazy(() => import('./GlobalSearchPalette'))

const NAV_ITEMS = [
  { to: '/dashboard', icon: HomeIcon, label: 'Início' },
  { to: '/transactions', icon: TransactionsIcon, label: 'Transações' },
  { to: '/accounts', icon: BankIcon, label: 'Contas' },
  { to: '/budgets', icon: BudgetIcon, label: 'Orçamentos' },
  { to: '/goals', icon: GoalIcon, label: 'Metas' },
  { to: '/savings', icon: SavingsIcon, label: 'Reservas' },
  { to: '/investments', icon: InvestmentIcon, label: 'Investimentos' },
  { to: '/reports', icon: ReportIcon, label: 'Relatórios' },
  { to: '/categories', icon: TagIcon, label: 'Categorias' },
]
const PROFILE_ITEM = { to: '/profile', icon: UserIcon, label: 'Perfil' }
const ADMIN_ITEM = { to: '/admin', icon: ShieldIcon, label: 'Admin' }

export function screenName(pathname) {
  const item = [...NAV_ITEMS, PROFILE_ITEM, ADMIN_ITEM].find(({ to }) => to === pathname)
  return item?.label || 'a tela'
}

const MOBILE_PRIMARY_PATHS = ['/dashboard', '/transactions', '/savings', '/goals']

const NavItem = ({ to, icon: Icon, label, onClick }) => (
  <NavLink
    to={to}
    onClick={onClick}
    className={({ isActive }) =>
      clsx(
        'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm no-underline hover:no-underline',
        isActive
          ? 'bg-[--brand-50] font-semibold text-[--text-brand]'
          : 'font-medium text-[--text-secondary] hover:bg-[--bg-hover] hover:text-[--text-primary]',
      )
    }
  >
    <Icon size={18} className="shrink-0" />
    {label}
  </NavLink>
)

export default function Navigation() {
  const { user, logout, isAdmin } = useAuth()
  const { transactions } = useTransactions()
  const { creditCards } = useCreditCards()
  const { categories } = useCategories()
  const { goals } = useGoals()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [avatarSrc, setAvatarSrc] = useState('')
  const [profileName, setProfileName] = useState(user?.displayName?.trim() || 'Usuário')

  useEffect(() => {
    const refreshAvatar = () => {
      let savedPhoto = ''
      try {
        savedPhoto =
          localStorage.getItem(`meu_real_photo_${user?.uid}`) ||
          localStorage.getItem(`cfp_photo_${user?.uid}`) ||
          ''
      } catch {
        // A imagem do provedor continua disponível em navegação privada.
      }
      setAvatarSrc(savedPhoto || user?.photoURL || '')
      setProfileName(user?.displayName?.trim() || 'Usuário')
    }
    refreshAvatar()
    window.addEventListener('meu-real-profile-updated', refreshAvatar)
    window.addEventListener('storage', refreshAvatar)
    return () => {
      window.removeEventListener('meu-real-profile-updated', refreshAvatar)
      window.removeEventListener('storage', refreshAvatar)
    }
  }, [user?.uid, user?.photoURL])

  const mobileTriggerRef = React.useRef(null)
  const mobileDrawerRef = React.useRef(null)
  const accounts = useAccounts()?.accounts
  const accountItems = isAdmin ? [PROFILE_ITEM, ADMIN_ITEM] : [PROFILE_ITEM]
  const allItems = [...NAV_ITEMS, ...accountItems]
  const mobilePrimaryItems = MOBILE_PRIMARY_PATHS.map((path) =>
    allItems.find((item) => item.to === path),
  ).filter(Boolean)
  const mobileMoreItems = allItems.filter((item) => !MOBILE_PRIMARY_PATHS.includes(item.to))
  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const handleGlobalSearchShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }

    document.addEventListener('keydown', handleGlobalSearchShortcut)
    return () => document.removeEventListener('keydown', handleGlobalSearchShortcut)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return undefined

    const previousOverflow = document.body.style.overflow
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    const getFocusableElements = () =>
      Array.from(mobileDrawerRef.current?.querySelectorAll(focusableSelector) || []).filter(
        (element) =>
          !element.hasAttribute('hidden') &&
          element.getAttribute('aria-hidden') !== 'true' &&
          element.getClientRects().length > 0,
      )

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMobileOpen(false)
        return
      }

      if (event.key !== 'Tab') return

      const drawer = mobileDrawerRef.current
      const focusableElements = getFocusableElements()

      if (!drawer || focusableElements.length === 0) {
        event.preventDefault()
        drawer?.focus()
        return
      }

      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      const active = document.activeElement
      const focusOutsideDrawer = !drawer.contains(active)

      if (event.shiftKey && (active === first || focusOutsideDrawer)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || focusOutsideDrawer)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown, true)

    const focusTimer = window.setTimeout(() => {
      const firstFocusable = getFocusableElements()[0]
      ;(firstFocusable || mobileDrawerRef.current)?.focus()
    }, 0)

    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown, true)
      mobileTriggerRef.current?.focus?.()
    }
  }, [mobileOpen])

  return (
    <>
      <TopNavigation
        items={NAV_ITEMS}
        accountItems={accountItems}
        profileName={profileName}
        avatarSrc={avatarSrc}
        onAvatarError={() => setAvatarSrc('')}
        onSearch={() => setSearchOpen(true)}
        onLogout={logout}
      />

      <nav className="aurora-bottom-nav glass-bar fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-2 right-2 z-[70] mx-auto grid max-w-xl grid-cols-5 items-stretch rounded-full p-1 lg:hidden">
        {mobilePrimaryItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx(
                'flex min-h-14 w-full min-w-0 flex-col items-center justify-center rounded-full px-0.5 py-1 transition-colors min-[360px]:px-1 sm:px-3',
                !isActive && 'text-[--text-primary]',
              )
            }
          >
            <>
              <div className="relative flex h-7 w-8 items-center justify-center">
                <Icon size={18} />
              </div>
              <span className="aurora-bottom-nav__label">{label}</span>
            </>
          </NavLink>
        ))}

        <button
          ref={mobileTriggerRef}
          type="button"
          className="flex min-h-14 w-full min-w-0 flex-col items-center justify-center rounded-full px-0.5 py-1 text-[--text-primary] min-[360px]:px-1 sm:px-3"
          onClick={() => setMobileOpen((current) => !current)}
          aria-current={
            mobileMoreItems.some(({ to }) => location.pathname === to) ? 'true' : undefined
          }
          aria-expanded={mobileOpen}
          aria-controls="mobile-more-menu"
          aria-haspopup="dialog"
        >
          <div className="flex h-7 w-8 items-center justify-center">
            <Menu size={18} />
          </div>
          <span className="text-xs font-medium">Mais</span>
        </button>
      </nav>

      {searchOpen && (
        <React.Suspense fallback={null}>
          <GlobalSearchPalette
            onClose={() => setSearchOpen(false)}
            userId={user?.uid}
            pages={[
              ...allItems.map(({ label, to }) => [label, to]),
              ['Cartões e faturas', '/transactions?view=cards'],
            ]}
            accounts={accounts}
            transactions={transactions}
            categories={categories}
            goals={goals}
            creditCards={creditCards}
          />
        </React.Suspense>
      )}

      {mobileOpen && (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={() => setMobileOpen(false)}
          />
          <motion.div
            ref={mobileDrawerRef}
            id="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Mais opções de navegação"
            tabIndex={-1}
            className="aurora-mobile-drawer glass-sheet fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] left-2 top-[max(0.5rem,env(safe-area-inset-top))] z-[60] flex w-[min(18rem,86vw)] flex-col overflow-hidden rounded-3xl lg:hidden"
            initial={{ x: -304 }}
            animate={{ x: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          >
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-2">
                <div className="aurora-brand-mark flex h-8 w-8 items-center justify-center rounded-xl bg-[--brand-600]">
                  <TrendingUp size={16} className="text-[--on-primary]" />
                </div>
                <div>
                  <p className="text-lg font-black text-[--text-primary]">Meu Real</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[--text-tertiary] hover:bg-[--bg-hover]"
                aria-label="Fechar menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-3 pb-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  setSearchOpen(true)
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[--text-secondary] hover:bg-[--bg-hover]"
              >
                <Search size={17} aria-hidden="true" />
                Buscar no Meu Real
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3">
              {mobileMoreItems.map((item) => (
                <NavItem key={item.to} {...item} onClick={() => setMobileOpen(false)} />
              ))}
            </nav>

            <div className="space-y-2 border-t border-[--border-subtle] p-4">
              <ThemeToggle fullWidth />
              <Button
                variant="ghost"
                fullWidth
                className="justify-start gap-3 text-[--danger-text]"
                onClick={logout}
              >
                <LogOut size={16} />
                Sair da conta
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </>
  )
}
