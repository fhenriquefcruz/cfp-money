// src/components/Admin.jsx
import React, { useState, useEffect } from 'react'
import {
  Shield,
  Users,
  Lock,
  Unlock,
  Clock,
  AlertTriangle,
  ChevronDown,
  Search,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { Button, Card, Modal } from './ui'
import { adminListUsers, adminSetUserAccess } from '../services/adminGateway'
import { formatRelativeActivity, getUserActivityState } from '../domain/userActivity'
import SupportAdminCard from './SupportAdminCard'
import PageHeader from './PageHeader'

const formatDay = (value) => {
  const date = value?.toDate ? value.toDate() : new Date(value || NaN)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR')
}

function StatusBadge({ u, currentAdmin = false }) {
  const [label, tone] = currentAdmin
    ? ['Administrador', 'active']
    : u.blocked
      ? ['Bloqueado', 'blocked']
      : ['Ativo', 'active']
  return (
    <span className="admin-status-badge admin-tone" data-tone={tone}>
      <span className="admin-status-dot" />
      {label}
    </span>
  )
}

function UserRow({ u, onAccess, currentAdmin = false }) {
  const [expanded, setExpanded] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const name = u.displayName || u.email
  const activity = getUserActivityState(u)
  const testName = /^(test|teste)$/i.test(String(u.displayName || '').trim())
  return (
    <>
      {/* Linha principal — grid fixo */}
      <div className="admin-user-row">
        {/* Coluna 1: usuário */}
        <button
          className="admin-user-identity"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <div className="admin-user-avatar">
            {(u.displayName || u.email || 'U')[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="admin-user-name">
              {u.displayName || '—'}
              {testName && (
                <span className="ml-2 text-xs font-semibold text-[--warning-text]">
                  Nome de teste
                </span>
              )}
              {u.blocked && (
                <span className="ml-2 text-xs font-semibold text-[--danger-text] md:hidden">
                  Bloqueado
                </span>
              )}
            </p>
            <p className="admin-user-email">{u.email}</p>
          </div>
          <ChevronDown size={12} className="admin-user-chevron" data-expanded={expanded} />
        </button>

        {/* Coluna 2: badge de status (oculto em mobile muito pequeno) */}
        <div className="admin-desktop-cell">
          <StatusBadge u={u} currentAdmin={currentAdmin} />
        </div>

        {/* Coluna 3: atividade recente */}
        <div className="admin-activity-cell">
          <p className="admin-activity-state" data-online={activity.online}>
            {activity.online ? 'Online agora' : 'Offline'}
          </p>
          <p className="admin-activity-age">{formatRelativeActivity(activity.date)}</p>
        </div>

        {/* Coluna 4: ações agrupadas */}
        <div>
          {currentAdmin ? null : u.blocked ? (
            <button
              onClick={() => onAccess(u.uid, 'unblock')}
              className="admin-icon-action"
              data-action="unblock"
              title="Desbloquear"
              aria-label={`Desbloquear ${name}`}
            >
              <Unlock size={13} />
            </button>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="admin-icon-action"
              data-action="block"
              title="Bloquear"
              aria-label={`Bloquear ${name}`}
            >
              <Lock size={13} />
            </button>
          )}
        </div>
      </div>

      <Modal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        title={`Bloquear ${name}?`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirming(false)
                onAccess(u.uid, 'block')
              }}
            >
              Bloquear
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[--text-secondary]">
          A pessoa só poderá abrir o Perfil. Os lançamentos continuam guardados, e você pode
          desbloquear quando quiser.
        </p>
      </Modal>

      {/* Expansão: badge mobile + detalhes */}
      {expanded && (
        <div className="admin-user-expanded">
          <div className="admin-mobile-badges">
            <StatusBadge u={u} currentAdmin={currentAdmin} />
          </div>
          <div className="admin-user-details">
            {[
              ['Cadastro', formatDay(u.createdAt)],
              ['Último login', formatRelativeActivity(u.lastSignInAt)],
              ['Última atividade', formatRelativeActivity(activity.date)],
            ].map(([label, value]) => (
              <div key={label}>
                <span className="admin-detail-label">{label}: </span>
                <span className="admin-detail-value">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

export default function Admin() {
  const { user, isAdmin } = useAuth()
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [activityFilter, setActivityFilter] = useState('all')
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    if (!isAdmin) return undefined
    let active = true

    adminListUsers()
      .then((data) => {
        if (active) setUsers(data)
      })
      .catch((loadError) => {
        if (active) setError(loadError?.message || 'Não foi possível carregar os usuários.')
      })

    return () => {
      active = false
    }
  }, [isAdmin])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const runAccessAction = async (command, successMessage) => {
    setActionError('')
    try {
      await adminSetUserAccess(command)
      setUsers(await adminListUsers())
      showToast(successMessage)
      return true
    } catch (actionFailure) {
      setActionError(actionFailure?.message || 'Não foi possível concluir a ação administrativa.')
      return false
    }
  }

  const handleAccess = (uid, action) =>
    runAccessAction(
      { targetUid: uid, action },
      action === 'block' ? 'Usuário bloqueado.' : 'Usuário desbloqueado.',
    )

  if (!isAdmin)
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
        <Shield size={40} className="admin-detail-label" />
        <p className="text-lg font-bold text-[--text-primary]">Acesso restrito</p>
        <p className="admin-users-empty-text">Área exclusiva para administradores.</p>
      </div>
    )

  if (error)
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
        <AlertTriangle size={40} className="text-[--danger-icon]" />
        <p className="text-base font-bold text-[--text-primary]">Erro ao carregar dados</p>
        <p className="admin-users-empty-text">{error}</p>
      </div>
    )

  const now = new Date()
  const query = search.trim().toLowerCase()
  const day = 86_400_000
  const week = 7 * day
  const month = 30 * day
  const state = (u) => getUserActivityState(u, now)
  const filtered = users
    .filter((u) => {
      const activity = state(u)
      return (
        (!query ||
          u.email?.toLowerCase().includes(query) ||
          u.displayName?.toLowerCase().includes(query)) &&
        (activityFilter === 'all' ||
          (activityFilter === 'online' && activity.online) ||
          (activityFilter === '24h' && activity.age !== null && activity.age <= day) ||
          (activityFilter === '7d' && activity.age !== null && activity.age <= week) ||
          (activityFilter === '30d+' && activity.age >= month) ||
          (activityFilter === 'untracked' && activity.age === null))
      )
    })
    .sort((a, b) => (state(b).date?.getTime() || 0) - (state(a).date?.getTime() || 0))

  const stats = [
    ['Total', users.length, <Users size={15} />, 'neutral'],
    ['Bloqueados', users.filter((u) => u.blocked).length, <Lock size={15} />, 'blocked'],
    ['Online agora', users.filter((u) => state(u).online).length, <Users size={15} />, 'active'],
    [
      'Inativos 30+ dias',
      users.filter((u) => state(u).age >= month).length,
      <Clock size={15} />,
      'blocked',
    ],
  ]

  return (
    <div className="operational-page admin-premium mx-auto min-w-0 max-w-[1600px] space-y-5 pb-24 lg:pb-6">
      <PageHeader title="Painel Admin" subtitle="Usuários cadastrados e controle de acesso" />

      {toast && (
        <div className="p-3 rounded-xl bg-[--success-bg] border border-[--success-border] text-[--success-text] text-sm font-medium">
          {toast}
        </div>
      )}
      {actionError && (
        <p
          role="alert"
          className="rounded-xl border border-[--danger-border] bg-[--danger-bg] p-3 text-sm text-[--danger-text]"
        >
          {actionError}
        </p>
      )}

      {/* Stats */}
      <div className="operational-summary-grid admin-summary-grid">
        {stats.map(([label, value, icon, tone]) => (
          <Card key={label} className="!p-4">
            <div className="admin-stat-icon admin-tone" data-tone={tone}>
              {icon}
            </div>
            <p className="text-2xl font-black text-[--text-primary]">{value}</p>
            <p className="text-xs text-[--text-tertiary]">{label}</p>
          </Card>
        ))}
      </div>

      <SupportAdminCard />

      {/* Tabela de usuários */}
      <Card className="admin-users-surface !p-0 overflow-hidden">
        {/* Cabeçalho da tabela */}
        <div className="admin-users-toolbar">
          <h2 className="text-sm font-bold text-[--text-primary]">
            Usuários <span className="text-[--text-tertiary] font-normal">({filtered.length})</span>
          </h2>
          <div className="admin-users-filters">
            <select
              value={activityFilter}
              onChange={(event) => setActivityFilter(event.target.value)}
              className="admin-filter-select"
              aria-label="Filtrar usuários por atividade"
            >
              <option value="all">Toda atividade</option>
              <option value="online">Online agora</option>
              <option value="24h">Últimas 24h</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d+">Sem acesso há 30+ dias</option>
              <option value="untracked">Sem registro ainda</option>
            </select>
            <div className="admin-search">
              <Search size={13} className="admin-search-icon" />
              <input
                placeholder="Buscar..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="admin-search-input"
              />
            </div>
          </div>
        </div>

        <div className="admin-activity-note">
          “Online agora” = atividade nos últimos 5 minutos; não confirma sessão em tempo real.
        </div>

        {/* Header de colunas */}
        <div className="admin-users-header">
          <span className="admin-users-heading">Usuário</span>
          <span className="admin-users-heading admin-users-heading--desktop">Status</span>
          <span className="admin-users-heading admin-users-heading--desktop">Atividade</span>
          <span className="admin-users-heading admin-users-heading--actions">Ações</span>
        </div>

        {filtered.length === 0 ? (
          <div className="admin-users-empty">
            <Users size={28} className="admin-users-empty-icon" />
            <p className="admin-users-empty-text">
              {search || activityFilter !== 'all'
                ? 'Nenhum usuário corresponde aos filtros.'
                : 'Nenhum usuário cadastrado.'}
            </p>
          </div>
        ) : (
          filtered.map((u) => (
            <UserRow
              key={u.uid}
              u={u}
              onAccess={handleAccess}
              currentAdmin={isAdmin && u.uid === user?.uid}
            />
          ))
        )}
      </Card>
    </div>
  )
}
