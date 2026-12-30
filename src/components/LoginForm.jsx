import React, { useState } from 'react'
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { cleanEmail, isEmail, suggestEmail } from '../domain/tolerantInput'
import { useFieldCheck } from '../hooks/useFieldCheck'
import { Button, Input } from './ui'

const PASSWORD_LENGTH = 6
const WORKING = {
  login: 'Conferindo seus dados',
  register: 'Criando sua conta',
  forgot: 'Enviando o link',
}
const field = 'min-h-12 rounded-2xl bg-[--bg-elevated] shadow-sm'

const checkEmail = (value) => {
  const email = cleanEmail(value)
  if (!email) return 'Escreva seu e-mail.'
  if (!email.includes('@')) return 'Falta o @, como em nome@exemplo.com.'
  return isEmail(email) ? '' : 'Falta o final do endereço, como em nome@exemplo.com.'
}

function PasswordHint({ length }) {
  const missing = PASSWORD_LENGTH - length
  if (missing <= 0)
    return (
      <span className="inline-flex items-center gap-1.5 text-[--success-text]">
        <Check size={13} aria-hidden="true" /> Tamanho certo
      </span>
    )
  if (!length) return `Use ${PASSWORD_LENGTH} caracteres ou mais.`
  return missing === 1 ? 'Falta 1 caractere.' : `Faltam ${missing} caracteres.`
}

// Criar conta começa só pelo e-mail; nome e senha aparecem quando ele está certo.
export default function LoginForm({ mode, action, loading, disabled, onForgot, onEdit, onSubmit }) {
  const isRegister = mode === 'register'
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [emailDone, setEmailDone] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const showRest = !isRegister || emailDone
  const [emailLeft, setEmailLeft] = useState(false)
  // Só depois de sair do campo: durante a digitação todo e-mail parece errado.
  const suggestion = emailLeft && suggestEmail(form.email)

  const rules = { email: checkEmail }
  if (isRegister && emailDone)
    rules.name = (value) => (value.trim() ? '' : 'Diga como podemos chamar você.')
  if (mode === 'login') rules.password = (value) => (value ? '' : 'Escreva sua senha.')
  if (isRegister && emailDone)
    rules.password = (value) =>
      value.length < PASSWORD_LENGTH ? `Use ${PASSWORD_LENGTH} caracteres ou mais.` : ''
  const check = useFieldCheck(form, rules)

  const set = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }))
    onEdit()
  }

  const submit = (event) => {
    event.preventDefault()
    if (!check.checkAll()) return
    if (!showRest) {
      check.reset()
      setEmailDone(true)
      return
    }
    onSubmit({ ...form, name: form.name.trim(), email: cleanEmail(form.email) })
  }

  return (
    <form ref={check.formRef} onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <Input
          label="E-mail"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="voce@exemplo.com"
          value={form.email}
          onChange={(event) => {
            setEmailLeft(false)
            set('email', event.target.value)
          }}
          onBlur={() => {
            check.leave('email')()
            setTimeout(() => setEmailLeft(true), 150)
          }}
          icon={<Mail size={17} />}
          error={check.errors.email}
          required
          autoComplete="email"
          autoFocus
          className={field}
        />
        {suggestion && (
          <button
            type="button"
            onClick={() => set('email', suggestion)}
            className="min-h-11 px-1 text-left text-sm font-bold text-[--text-brand] hover:underline"
          >
            Você quis dizer {suggestion}?
          </button>
        )}
      </div>

      {isRegister && emailDone && (
        <Input
          label="Como podemos chamar você?"
          type="text"
          placeholder="Seu nome"
          value={form.name}
          onChange={(event) => set('name', event.target.value)}
          onBlur={check.leave('name')}
          icon={<User size={17} />}
          error={check.errors.name}
          required
          autoComplete="name"
          autoFocus
          className={field}
        />
      )}

      {mode !== 'forgot' && showRest && (
        <div>
          <Input
            label="Senha"
            type={showPassword ? 'text' : 'password'}
            value={form.password}
            onChange={(event) => set('password', event.target.value)}
            onBlur={check.leave('password')}
            icon={<Lock size={17} />}
            error={check.errors.password}
            required
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            className={field}
            iconRight={
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-[--text-tertiary] transition-colors hover:bg-[--bg-hover] hover:text-[--text-primary]"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
          {isRegister ? (
            !check.errors.password && (
              <p className="mt-1.5 text-xs text-[--text-secondary]" aria-live="polite">
                <PasswordHint length={form.password.length} />
              </p>
            )
          ) : (
            <button
              type="button"
              onClick={onForgot}
              className="mt-1 min-h-11 px-1 text-xs font-bold text-[--text-brand] hover:underline"
            >
              Esqueci a senha
            </button>
          )}
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={loading}
        loadingLabel={WORKING[mode]}
        disabled={loading || disabled}
        className="login-primary-action min-h-[52px] rounded-2xl text-[15px] shadow-lg"
        iconRight={<ArrowRight size={17} />}
      >
        {showRest ? action : 'Continuar'}
      </Button>
    </form>
  )
}
