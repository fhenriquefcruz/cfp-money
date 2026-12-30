import React, { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { clsx } from 'clsx'
import { LogOut, Search, TrendingUp } from 'lucide-react'
import ThemeToggle from './ThemeToggle'

const pill =
  'flex min-h-11 items-center rounded-full no-underline hover:no-underline hover:bg-[--bg-hover] hover:text-[--text-primary]'

// Menu do computador. No celular, a barra de baixo faz este papel.
export default function TopNavigation({
  items,
  accountItems,
  profileName,
  avatarSrc,
  onAvatarError,
  onSearch,
  onLogout,
}) {
  return (
    <header className="aurora-top-nav glass-bar absolute left-8 right-9 top-3 z-50 mx-auto hidden h-16 max-w-[1680px] items-center gap-2 rounded-[20px] px-3 lg:flex">
      <Link
        to="/dashboard"
        tabIndex={-1}
        aria-hidden="true"
        className="flex shrink-0 items-center gap-2.5 text-[--text-primary] no-underline hover:no-underline"
      >
        <span className="aurora-brand-mark flex h-9 w-9 items-center justify-center rounded-xl">
          <TrendingUp size={17} />
        </span>
        <span className="hidden text-base font-black min-[1440px]:block">Meu Real</span>
      </Link>

      <nav
        aria-label="Navegação principal"
        className="flex min-w-0 flex-1 items-center justify-center gap-0.5"
      >
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx(
                pill,
                'gap-2 px-2.5 text-[13px] font-semibold min-[1440px]:px-3 min-[1440px]:text-sm',
                isActive ? 'bg-[--brand-50] text-[--text-brand]' : 'text-[--text-secondary]',
              )
            }
          >
            <Icon size={18} aria-hidden="true" className="hidden shrink-0 min-[1440px]:block" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={onSearch}
          aria-label="Abrir busca global"
          title="Buscar (Ctrl K)"
          className={clsx(pill, 'w-11 justify-center text-[--text-secondary]')}
        >
          <Search size={18} aria-hidden="true" />
        </button>
        <ThemeToggle compact className="!border-transparent !bg-transparent !shadow-none" />
        <AccountMenu {...{ accountItems, profileName, avatarSrc, onAvatarError, onLogout }} />
      </div>
    </header>
  )
}

function AccountMenu({ accountItems, profileName, avatarSrc, onAvatarError, onLogout }) {
  const { pathname } = useLocation()
  const menuId = useId()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)

  // Escolher um destino fecha o menu e devolve o foco ao botão, mesmo se já estava na tela.
  const choose = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  useEffect(() => setOpen(false), [pathname])

  useEffect(() => {
    if (!open) return undefined
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const closeWithEscape = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', closeWithEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', closeWithEscape)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Menu de ${profileName}`}
        className={clsx(
          'flex h-11 w-11 items-center justify-center rounded-full hover:bg-[--bg-hover]',
          accountItems.some(({ to }) => to === pathname) && 'ring-2 ring-inset ring-[--brand-500]',
        )}
      >
        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[--brand-100] text-sm font-black text-[--brand-700]">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt=""
              className="h-full w-full object-cover"
              onError={onAvatarError}
            />
          ) : (
            profileName[0].toUpperCase()
          )}
        </span>
      </button>
      <div
        id={menuId}
        hidden={!open}
        className="glass-sheet absolute right-0 top-full mt-[18px] w-56 rounded-2xl border border-[--border-default] p-2"
      >
        <p className="truncate px-3 py-2 text-sm font-bold text-[--text-primary]">{profileName}</p>
        {accountItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            onClick={choose}
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-[--text-secondary] no-underline hover:bg-[--bg-hover] hover:text-[--text-primary] hover:no-underline"
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-[--danger-text] hover:bg-[--danger-bg]"
        >
          <LogOut size={18} aria-hidden="true" />
          Sair
        </button>
      </div>
    </div>
  )
}
