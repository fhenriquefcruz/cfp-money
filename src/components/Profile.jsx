// src/components/Profile.jsx
import React, { useState, useRef } from 'react'
import { User, LogOut, Camera, Key, Save } from 'lucide-react'
import {
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth'
import { useAuth } from '../contexts/AuthContext'
import { Card, Button, Input, Modal } from './ui'
import { auth } from '../services/firebase'
import PrivacyDataCardRouter from './PrivacyDataCardRouter'
import EmailNotificationsCard from './EmailNotificationsCard'
import PwaInstallCard from './PwaInstallCard'
import SupportCard from './SupportCard'
import { emailNotificationsEnabled } from '../config/runtimeFeatures'
import PageHeader from './PageHeader'

export default function Profile() {
  const { user, logout } = useAuth()
  const fileInputRef = useRef(null)

  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [photoPreview, setPhotoPreview] = useState(null)
  const [photoBase64, setPhotoBase64] = useState(null)
  const [saving, setSaving] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [showPassModal, setShowPassModal] = useState(false)
  const [passForm, setPassForm] = useState({ current: '', new: '', confirm: '' })
  const [passError, setPassError] = useState('')

  const toast = (msg) => {
    setSuccessMsg(msg)
    setErrorMsg('')
    setTimeout(() => setSuccessMsg(''), 3500)
  }
  const toastErr = (msg) => {
    setErrorMsg(msg)
    setSuccessMsg('')
    setTimeout(() => setErrorMsg(''), 4000)
  }

  // ── Foto ──
  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      toastErr('Imagem deve ter no máximo 2MB')
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => {
      setPhotoPreview(ev.target.result)
      setPhotoBase64(ev.target.result)
    }
    reader.readAsDataURL(file)
  }

  // ── Salvar nome + foto ──
  // Usa auth.currentUser diretamente — nunca causa logout
  const handleSaveProfile = async () => {
    if (!displayName.trim()) {
      toastErr('O nome não pode ficar em branco.')
      return
    }
    setSaving(true)
    try {
      const currentUser = auth.currentUser
      if (!currentUser) throw new Error('Sessão expirada. Faça login novamente.')

      const updates = { displayName: displayName.trim() }

      if (photoBase64) {
        // Salva foto como base64 no localStorage (sem Firebase Storage)
        localStorage.setItem(`meu_real_photo_${currentUser.uid}`, photoBase64)
        updates.photoURL = photoBase64
      }

      await updateProfile(currentUser, updates)
      // Atualiza a foto da navegação sem exigir recarga ou novo login.
      window.dispatchEvent(new Event('meu-real-profile-updated'))
      toast('✓ Perfil atualizado com sucesso!')
    } catch (err) {
      toastErr('Erro ao salvar: ' + (err.message || 'Tente novamente.'))
    } finally {
      setSaving(false)
    }
  }

  // ── Alterar senha ──
  const handleChangePassword = async () => {
    setPassError('')
    if (!passForm.current) {
      setPassError('Informe a senha atual.')
      return
    }
    if (passForm.new.length < 6) {
      setPassError('Nova senha: mínimo 6 caracteres.')
      return
    }
    if (passForm.new !== passForm.confirm) {
      setPassError('As senhas não coincidem.')
      return
    }
    setSaving(true)
    try {
      const currentUser = auth.currentUser
      const cred = EmailAuthProvider.credential(currentUser.email, passForm.current)
      await reauthenticateWithCredential(currentUser, cred)
      await updatePassword(currentUser, passForm.new)
      toast('✓ Senha alterada com sucesso!')
      setShowPassModal(false)
      setPassForm({ current: '', new: '', confirm: '' })
    } catch (err) {
      const msgs = {
        'auth/wrong-password': 'Senha atual incorreta.',
        'auth/invalid-credential': 'Senha atual incorreta.',
        'auth/too-many-requests': 'Muitas tentativas. Aguarde.',
      }
      setPassError(msgs[err.code] || err.message)
    } finally {
      setSaving(false)
    }
  }

  // Foto: preview novo → localStorage → photoURL do Firebase → inicial
  const avatarSrc =
    photoPreview ||
    localStorage.getItem(`meu_real_photo_${user?.uid}`) ||
    localStorage.getItem(`cfp_photo_${user?.uid}`) ||
    user?.photoURL ||
    null
  const initials = (user?.displayName || user?.email || 'U')[0].toUpperCase()

  return (
    <div className="operational-page profile-premium mx-auto w-full min-w-0 max-w-3xl space-y-5 pb-24 lg:pb-6">
      <PageHeader title="Perfil" subtitle="Seus dados e preferências." />

      {successMsg && (
        <div className="p-3 rounded-xl bg-[--success-bg] border border-[--success-border] text-[--success-text] text-sm font-medium">
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-[--danger-bg] border border-[--danger-border] text-[--danger-text] text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* ── Informações pessoais ── */}
      <Card>
        <h2 className="text-sm font-bold text-[--text-primary] mb-5">Informações pessoais</h2>

        {/* Avatar */}
        <div className="flex items-center gap-4 mb-6">
          <div className="relative flex-shrink-0">
            <div className="w-16 h-16 rounded-2xl bg-[--brand-600] flex items-center justify-center text-2xl font-black text-[--on-primary] overflow-hidden">
              {avatarSrc ? (
                <img src={avatarSrc} className="w-full h-full object-cover" alt="Foto de perfil" />
              ) : (
                initials
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-1 -right-1 w-7 h-7 bg-[--brand-600] rounded-full flex items-center justify-center text-[--on-primary] shadow-md hover:bg-[--brand-700] transition-colors"
              title="Alterar foto"
            >
              <Camera size={13} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoChange}
            />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-[--text-primary]">{user?.displayName || 'Usuário'}</p>
            <p className="break-all text-sm text-[--text-tertiary]">{user?.email}</p>
            <p className="mt-0.5 text-xs text-[--text-tertiary]">
              O e-mail é seu acesso e não muda. Foto de até 2 MB.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <Input
            label="Nome completo"
            value={displayName}
            icon={<User size={15} />}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Seu nome completo"
          />

          <Button
            variant="primary"
            onClick={handleSaveProfile}
            loading={saving}
            icon={<Save size={15} />}
          >
            Salvar alterações
          </Button>
        </div>

        <div className="pt-5 mt-5 border-t border-[--border-subtle] space-y-2">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setShowPassModal(true)}
            icon={<Key size={15} />}
          >
            Alterar senha
          </Button>

          <Button variant="danger" fullWidth onClick={logout} icon={<LogOut size={15} />}>
            Sair da conta
          </Button>
        </div>
      </Card>

      <PwaInstallCard />

      {emailNotificationsEnabled && <EmailNotificationsCard />}

      <SupportCard />

      <PrivacyDataCardRouter />

      {/* ── Modal: Alterar senha ── */}
      <Modal
        isOpen={showPassModal}
        onClose={() => {
          setShowPassModal(false)
          setPassError('')
          setPassForm({ current: '', new: '', confirm: '' })
        }}
        title="Alterar senha"
      >
        <div className="space-y-4">
          <Input
            type="password"
            label="Senha atual"
            placeholder="••••••••"
            value={passForm.current}
            onChange={(e) => setPassForm((f) => ({ ...f, current: e.target.value }))}
          />
          <Input
            type="password"
            label="Nova senha"
            placeholder="Mínimo 6 caracteres"
            value={passForm.new}
            onChange={(e) => setPassForm((f) => ({ ...f, new: e.target.value }))}
          />
          <Input
            type="password"
            label="Confirmar nova senha"
            placeholder="Repita a nova senha"
            value={passForm.confirm}
            onChange={(e) => setPassForm((f) => ({ ...f, confirm: e.target.value }))}
          />
          {passError && (
            <p className="text-sm text-[--danger-text] bg-[--danger-bg] border border-[--danger-border] p-2.5 rounded-xl">
              {passError}
            </p>
          )}
          <Button variant="primary" fullWidth onClick={handleChangePassword} loading={saving}>
            Confirmar alteração
          </Button>
        </div>
      </Modal>
    </div>
  )
}
