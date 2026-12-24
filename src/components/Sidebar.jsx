// src/components/Sidebar.jsx
import React, { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  ArrowLeftRight,
  Tags,
  Target,
  PieChart,
  BarChart3,
  User,
  TrendingUp,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Shield,
  Bot,
  Crown,
  PiggyBank,
  Search,
  Landmark,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useAccounts } from '../contexts/AccountsContext'
import { usePlan } from '../contexts/PlanContext'
import { useCategories, useCreditCards, useGoals, useTransactions } from '../contexts/AppContext'
import { Button } from './ui'
import ThemeToggle from './ThemeToggle'
import { clsx } from 'clsx'

const GlobalSearchPalette = React.lazy(() => import('./GlobalSearchPalette'))

const NAV_GROUPS = [
  { label: 'Início', items: [{ to: '/dashboard', icon: LayoutDashboard, label: 'Início' }] },
  {
    label: 'Movimentações',
    items: [
      { to: '/accounts', icon: Landmark, label: 'Contas' },
      { to: '/transactions', icon: ArrowLeftRight, label: 'Transações' },
      { to: '/savings', icon: PiggyBank, label: 'Reservas' },
      { to: '/investments', icon: TrendingUp, label: 'Investimentos' },
    ],
  },
  {
    label: 'Planejamento',
    items: [
      { to: '/budgets', icon: PieChart, label: 'Orçamentos' },
      { to: '/goals', icon: Target, label: 'Metas' },
    ],
  },
  {
    label: 'Análise',
    items: [
      { to: '/reports', icon: BarChart3, label: 'Relatórios' },
      { to: '/money', icon: Bot, label: 'Money', premium: true },
    ],
  },
  {
    label: 'Configurações',
    items: [
      { to: '/categories', icon: Tags, label: 'Categorias' },
      { to: '/profile', icon: User, label: 'Perfil' },
    ],
  },
]

const MOBILE_PRIMARY_PATHS = ['/dashboard', '/transactions', '/savings', '/goals']

const NavItem = ({ to, icon: Icon, label, premium, collapsed, onClick }) => {
  const location = useLocation()
  const isActive = location.pathname === to

  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={clsx(
        'group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 no-underline transition-all duration-150',
        isActive
          ? 'bg-[--brand-600] text-[--on-primary] shadow-sm'
          : 'text-[--text-secondary] hover:bg-[--bg-hover] hover:text-[--text-primary]',
      )}
    >
      <span className="relative flex-shrink-0">
        <Icon size={18} />
        {premium && collapsed && (
          <Crown
            size={9}
            className={clsx(
              'absolute -right-1.5 -top-1.5',
              isActive ? 'text-[--on-primary]' : 'text-[--brand-600]',
            )}
          />
        )}
      </span>

      <AnimatePresence>
        {!collapsed && (
          <motion.span
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.2 }}
            className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-sm font-medium"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>

      {premium && !collapsed && (
        <span
          className={clsx(
            'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-black uppercase tracking-wide',
            isActive ? 'bg-black/10 text-[--on-primary]' : 'bg-[--brand-100] text-[--text-brand]',
          )}
        >
          <Crown size={9} />
          Premium
        </span>
      )}

      {isActive && !collapsed && !premium && (
        <motion.div layoutId="nav-indicator">
          <ChevronRight size={14} className="opacity-60" />
        </motion.div>
      )}

      {collapsed && (
        <div className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg bg-[--text-primary] px-2 py-1 text-xs font-medium text-[--bg-surface] opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
          {label}
          {premium ? ' · Premium' : ''}
        </div>
      )}
    </NavLink>
  )
}

export default function Sidebar() {
  const { user, logout, isAdmin } = useAuth()
  const { status } = usePlan()
  const { transactions } = useTransactions()
  const { creditCards } = useCreditCards()
  const { categories } = useCategories()
  const { goals } = useGoals()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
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
  const groups = isAdmin
    ? [...NAV_GROUPS, { label: 'Admin', items: [{ to: '/admin', icon: Shield, label: 'Admin' }] }]
    : NAV_GROUPS
  const accounts = useAccounts()?.accounts
  const allItems = groups.flatMap((group) => group.items)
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

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div
        className={clsx(
          'mb-2 flex items-center gap-3 p-4',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <div className="flex items-center gap-2.5">
          <div className="aurora-brand-mark flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[--brand-600]">
            <TrendingUp size={16} className="text-[--on-primary]" />
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden whitespace-nowrap"
              >
                <p className="text-base font-black text-[--text-primary]">Meu Real</p>
                <p className="text-xs text-[--text-tertiary]">
                  {status.isPremium ? 'Premium' : 'Plano básico'}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-[--text-tertiary] transition-colors hover:bg-[--bg-hover]"
            aria-label="Recolher menu lateral"
          >
            <Menu size={16} />
          </button>
        )}
      </div>

      {collapsed && (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl text-[--text-tertiary] transition-colors hover:bg-[--bg-hover]"
          aria-label="Expandir menu lateral"
        >
          <Menu size={16} />
        </button>
      )}

      <div className={clsx('mx-3 mb-3', collapsed && 'mx-auto')}>
        <NavLink
          to="/profile"
          title={collapsed ? 'Abrir meu perfil' : undefined}
          aria-label={`Abrir perfil de ${profileName}`}
          className={clsx(
            'group flex min-w-0 items-center rounded-2xl border border-[--border-subtle] bg-[--bg-surface] transition-colors hover:border-[--brand-300] hover:bg-[--brand-50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--brand-500]',
            collapsed ? 'h-11 w-11 justify-center p-1' : 'gap-2.5 p-2.5',
          )}
        >
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[--brand-200] bg-gradient-to-br from-[--brand-100] to-[--bg-elevated] text-xs font-black text-[--brand-700]">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Foto de perfil"
                className="h-full w-full object-cover"
                onError={() => setAvatarSrc('')}
              />
            ) : (
              <span aria-hidden="true">
                {(user?.displayName || user?.email || 'U')[0].toUpperCase()}
              </span>
            )}
          </div>
          {!collapsed && (
            <p className="min-w-0 flex-1 truncate text-xs font-bold text-[--text-primary]">
              {profileName}
            </p>
          )}
        </NavLink>
      </div>

      <div className={clsx('px-3 pb-2', collapsed && 'flex justify-center')}>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className={clsx(
            'group flex min-h-11 items-center rounded-xl border border-[--border-default] bg-[--bg-surface] text-[--text-secondary] transition-colors hover:border-[--brand-300] hover:text-[--text-primary]',
            collapsed ? 'w-11 justify-center px-0' : 'w-full gap-3 px-3',
          )}
          aria-label="Abrir busca global"
        >
          <Search size={17} aria-hidden="true" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 text-left text-xs font-semibold">Buscar</span>
              <kbd className="rounded-md bg-[--bg-hover] px-1.5 py-0.5 text-xs font-bold text-[--text-tertiary]">
                Ctrl K
              </kbd>
            </>
          )}
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-3" aria-label="Navegação principal">
        {groups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wide text-[--text-tertiary]">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavItem key={item.to} {...item} collapsed={collapsed} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={clsx(
          'space-y-2 border-t border-[--border-subtle] p-3',
          collapsed && 'flex flex-col items-center',
        )}
      >
        <ThemeToggle compact={collapsed} fullWidth={!collapsed} />

        <Button
          variant="ghost"
          fullWidth={!collapsed}
          className={clsx(
            'text-[--danger-text] hover:bg-[--danger-bg]',
            collapsed ? 'h-11 w-11 justify-center p-0' : 'justify-start gap-3',
          )}
          onClick={logout}
          aria-label={collapsed ? 'Sair da conta' : undefined}
        >
          <LogOut size={16} />
          {!collapsed && 'Sair'}
        </Button>
      </div>
    </div>
  )

  return (
    <>
      <motion.aside
        animate={{ width: collapsed ? 68 : 232 }}
        transition={{ duration: 0.2 }}
        className="aurora-sidebar sticky top-0 hidden h-screen flex-shrink-0 flex-col overflow-hidden border-r border-[--border-subtle] bg-[--bg-sidebar] lg:flex"
      >
        {sidebarContent}
      </motion.aside>

      <nav
        className="aurora-bottom-nav fixed bottom-0 left-0 right-0 z-[70] grid grid-cols-5 items-stretch overflow-x-clip border-t border-[--border-subtle] bg-[--bg-surface]/95 px-1 backdrop-blur-md sm:px-2 lg:hidden"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 8px)' }}
      >
        {mobilePrimaryItems.map(({ to, icon: Icon, label, premium }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx(
                'flex min-h-14 w-full min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 py-2 transition-all duration-150 max-[359px]:-translate-y-0.5 min-[360px]:px-1 sm:px-3',
                isActive ? 'text-[--brand-600]' : 'text-[--text-tertiary]',
              )
            }
          >
            {({ isActive }) => (
              <>
                <div
                  className={clsx(
                    'relative flex h-8 w-8 items-center justify-center rounded-xl transition-all',
                    isActive && 'bg-[--brand-100]',
                  )}
                >
                  <Icon size={18} />
                  {premium && (
                    <Crown size={9} className="absolute -right-0.5 -top-0.5 text-yellow-500" />
                  )}
                </div>
                <span className="aurora-bottom-nav__label">{label}</span>
              </>
            )}
          </NavLink>
        ))}

        <button
          ref={mobileTriggerRef}
          type="button"
          className="flex min-h-14 w-full min-w-0 flex-col items-center gap-1 px-0.5 py-2 text-[--text-tertiary] max-[359px]:-translate-y-0.5 min-[360px]:px-1 sm:px-3"
          onClick={() => setMobileOpen((current) => !current)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-more-menu"
          aria-haspopup="dialog"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl">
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
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-0 right-0 top-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden"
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
            className="aurora-mobile-drawer fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-0 top-0 z-[60] flex w-[min(18rem,86vw)] flex-col overflow-hidden bg-[--bg-sidebar] shadow-2xl lg:hidden"
            initial={{ x: -288 }}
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
                  <p className="text-xs text-[--text-tertiary]">
                    {status.isPremium ? 'Premium' : 'Plano básico'}
                  </p>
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
                <NavItem
                  key={item.to}
                  {...item}
                  collapsed={false}
                  onClick={() => setMobileOpen(false)}
                />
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
