// src/components/ui.jsx
import React from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { useWait } from '../hooks/useWait'
import { workingLabel } from '../utils/workingLabel'
const CalendarDateField = React.lazy(() => import('./CalendarDateField'))

function busyLabel(children, loadingLabel, wait) {
  if (wait === 'offline') return 'Sem internet'
  const text = React.Children.toArray(children).join('')
  const label = loadingLabel || (text.includes('[object') ? 'Só um instante' : workingLabel(text))
  // Só o verbo: a frase mais comprida faria o botão crescer e empurrar a tela.
  const [verb] = label.split(' ')
  return wait === 'slow' && verb.endsWith('ndo') ? `Ainda ${verb.toLowerCase()}` : label
}

export const Button = React.forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    loading = false,
    loadingLabel,
    disabled,
    onClick,
    icon,
    iconRight,
    className,
    ...props
  },
  ref,
) {
  const wait = useWait(loading)
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[--brand-500] disabled:cursor-not-allowed'
  const variants = {
    primary: 'glass-action bg-[--brand-600] text-[--on-primary] hover:bg-[--brand-700]',
    secondary:
      'bg-[--aurora-surface-elevated] border border-[--border-strong] text-[--text-primary] hover:bg-[--bg-hover]',
    ghost: 'text-[--text-secondary] hover:bg-[--bg-hover] hover:text-[--text-primary]',
    danger:
      'bg-[--danger-bg] text-[--danger-text] border border-[--danger-border] hover:bg-[--danger-bg] hover:opacity-80',
  }
  const sizes = {
    sm: 'min-h-11 px-3 py-1.5 text-xs',
    md: 'min-h-11 px-4 py-2 text-sm',
    lg: 'min-h-12 px-6 py-3 text-base',
  }
  return (
    <button
      ref={ref}
      className={clsx(
        base,
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        loading
          ? 'button-working cursor-progress px-2 motion-reduce:after:hidden'
          : 'disabled:opacity-50',
        className,
      )}
      // Ocupado, o botão ignora toques sem perder o foco: o teclado não volta ao começo da tela.
      disabled={!loading && disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={loading ? (event) => event.preventDefault() : onClick}
      {...props}
    >
      {!loading && icon && <span className="flex-shrink-0">{icon}</span>}
      {loading ? (
        <span aria-live="polite">{busyLabel(children, loadingLabel, wait)}</span>
      ) : (
        children
      )}
      {!loading && iconRight && <span className="flex-shrink-0">{iconRight}</span>}
    </button>
  )
})

const StandardInput = ({ label, error, icon, iconRight, className, ...props }) => {
  const generatedId = React.useId()
  const inputId = props.id || generatedId
  const errorId = `${inputId}-error`
  const dateRef = React.useRef(null)
  const isDateField = props.type === 'date' || props.type === 'month'
  const openDatePicker = () => {
    try {
      if (typeof dateRef.current?.showPicker === 'function') {
        dateRef.current.showPicker()
      } else {
        dateRef.current?.focus()
      }
    } catch {
      dateRef.current?.focus()
    }
  }

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[--text-secondary] block">
          {label}
        </label>
      )}
      <div className="relative">
        {icon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[--text-tertiary]">
            {icon}
          </div>
        )}
        <input
          ref={dateRef}
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : props['aria-describedby']}
          className={clsx(
            'min-h-11 w-full bg-[--bg-surface] border rounded-xl px-4 py-2.5 text-sm text-[--text-primary] placeholder:text-[--text-tertiary] focus:outline-none focus:ring-2 focus:ring-[--brand-500] transition-all',
            icon ? 'pl-10' : '',
            iconRight || isDateField ? 'pr-11' : '',
            error ? 'border-[--danger-icon]' : 'border-[--border-default]',
            className,
          )}
          {...props}
        />
        {isDateField ? (
          <button
            type="button"
            onClick={openDatePicker}
            aria-label={props.type === 'month' ? 'Abrir seletor de mês' : 'Abrir calendário'}
            className="absolute right-0 top-0 flex h-full min-h-11 w-11 items-center justify-center rounded-lg text-[--text-secondary] hover:bg-[--bg-hover] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M7 3v4M17 3v4M3 10h18" />
            </svg>
          </button>
        ) : iconRight ? (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">{iconRight}</div>
        ) : null}
      </div>
      {error && (
        <p id={errorId} className="text-xs text-[--danger-text]">
          {error}
        </p>
      )}
    </div>
  )
}

// Date fields share one visual calendar across forms; other inputs retain their native behavior.
export const Input = (props) =>
  props.type === 'date' ? (
    <React.Suspense fallback={<StandardInput {...props} />}>
      <CalendarDateField {...props} />
    </React.Suspense>
  ) : (
    <StandardInput {...props} />
  )

export const Select = ({ label, error, children, className, ...props }) => {
  const generatedId = React.useId()
  const selectId = props.id || generatedId
  const errorId = `${selectId}-error`

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-[--text-secondary]">
          {label}
        </label>
      )}
      <select
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : props['aria-describedby']}
        className={clsx(
          'min-h-11 w-full bg-[--bg-surface] border rounded-xl px-4 py-2.5 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500] transition-all',
          error ? 'border-[--danger-icon]' : 'border-[--border-default]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="text-xs text-[--danger-text]">
          {error}
        </p>
      )}
    </div>
  )
}

export const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEscape = true,
}) => {
  const titleId = React.useId()
  const dialogRef = React.useRef(null)
  const onCloseRef = React.useRef(onClose)
  // Em referência: travar o Esc durante um envio não pode refazer o foco da janela.
  const closeOnEscapeRef = React.useRef(closeOnEscape)

  React.useEffect(() => {
    onCloseRef.current = onClose
    closeOnEscapeRef.current = closeOnEscape
  }, [onClose, closeOnEscape])

  React.useEffect(() => {
    if (!isOpen) return undefined

    const previouslyFocused = document.activeElement
    const previousOverflow = document.body.style.overflow
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    const getFocusableElements = () =>
      Array.from(dialogRef.current?.querySelectorAll(focusableSelector) || []).filter(
        (element) =>
          !element.hasAttribute('hidden') &&
          element.getAttribute('aria-hidden') !== 'true' &&
          element.getClientRects().length > 0,
      )

    const handleKeyDown = (event) => {
      const dialog = dialogRef.current
      // O foco pode ainda não ter chegado à janela ou ter saído da tela; a de cima fecha com Esc.
      const lostFocus = !dialog?.contains(document.activeElement)
      if (event.key === 'Escape' && closeOnEscapeRef.current && lostFocus) {
        if ([...document.querySelectorAll('[role="dialog"]')].at(-1) === dialog)
          onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const focusableElements = getFocusableElements()

      if (!dialog || focusableElements.length === 0) {
        event.preventDefault()
        dialog?.focus()
        return
      }

      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      const active = document.activeElement
      const focusOutsideDialog = !dialog.contains(active)

      if (event.shiftKey && (active === first || focusOutsideDialog)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || focusOutsideDialog)) {
        event.preventDefault()
        first.focus()
      }
    }

    let viewportFrame = null
    const keepFocusedControlVisible = () => {
      if (viewportFrame) window.cancelAnimationFrame(viewportFrame)

      viewportFrame = window.requestAnimationFrame(() => {
        viewportFrame = window.requestAnimationFrame(() => {
          const dialog = dialogRef.current
          const active = document.activeElement

          if (!dialog || !active || !dialog.contains(active)) return

          active.scrollIntoView({
            block: 'center',
            inline: 'nearest',
            behavior: 'auto',
          })
        })
      })
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('resize', keepFocusedControlVisible)
    window.visualViewport?.addEventListener('resize', keepFocusedControlVisible)

    const focusTimer = window.setTimeout(() => {
      const firstFocusable = getFocusableElements()[0]
      ;(firstFocusable || dialogRef.current)?.focus()
    }, 0)

    return () => {
      window.clearTimeout(focusTimer)
      if (viewportFrame) window.cancelAnimationFrame(viewportFrame)
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('resize', keepFocusedControlVisible)
      window.visualViewport?.removeEventListener('resize', keepFocusedControlVisible)
      previouslyFocused?.focus?.()
    }
  }, [isOpen])

  if (!isOpen || typeof document === 'undefined') return null
  const sizes = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' }
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose()
      }}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : 'Janela de diálogo'}
        tabIndex={-1}
        onKeyDownCapture={(event) => {
          if (event.key !== 'Escape' || !closeOnEscape) return

          event.preventDefault()
          event.stopPropagation()
          onClose()
        }}
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className={clsx(
          'flex w-full max-h-[calc(100dvh-env(safe-area-inset-top,0px)-0.5rem)] flex-col overflow-hidden rounded-t-[28px] glass-sheet sm:max-h-[90vh] sm:rounded-[28px]',
          sizes[size],
        )}
      >
        {title && (
          <div className="z-10 flex flex-shrink-0 items-center justify-between border-b border-[--border-subtle] bg-[--bg-surface] px-4 py-3">
            <h3 id={titleId} className="text-lg font-bold text-[--text-primary]">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              disabled={!closeOnEscape}
              className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-xl text-[--text-tertiary] hover:bg-[--bg-hover] hover:text-[--text-primary] disabled:opacity-40"
              aria-label={`Fechar ${title}`}
            >
              &times;
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && (
          <div className="flex-shrink-0 border-t border-[--border-subtle] bg-[--bg-surface] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3 sm:p-4">
            {footer}
          </div>
        )}
      </motion.div>
    </div>,
    document.body,
  )
}

const CARD_VARIANTS = {
  default: '',
  elevated: 'aurora-card--elevated',
  glass: '',
  hero: 'aurora-card--hero',
}

export const Card = ({
  children,
  padding = true,
  variant = 'default',
  interactive = false,
  className,
  ...props
}) => (
  <div
    className={clsx(
      'aurora-card min-w-0 rounded-3xl',
      CARD_VARIANTS[variant] || CARD_VARIANTS.default,
      interactive && 'aurora-card--interactive',
      padding && 'p-4',
      className,
    )}
    {...props}
  >
    {children}
  </div>
)

export const Badge = ({ children, color }) => (
  <span
    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[--bg-hover] text-[--text-secondary]"
    style={color ? { color } : undefined}
  >
    {children}
  </span>
)

export const ProgressBar = ({ value, max, animated = false }) => {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="h-2 bg-[--bg-hover] rounded-full overflow-hidden">
      <div
        className={clsx(
          'h-full bg-[--brand-500] rounded-full',
          animated && 'transition-all duration-300',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

export const EmptyState = ({ icon, title, description, action }) => (
  <div className="text-center py-12">
    <div className="text-4xl mb-3">{icon}</div>
    <p className="text-base font-semibold text-[--text-primary]">{title}</p>
    <p className="text-sm text-[--text-tertiary] mt-1">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
)
