import React, { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Download, Share2, ShieldCheck, Smartphone, WifiOff } from 'lucide-react'
import SummarySection from './SummarySection'
import { Button } from './ui'
import { canPromptPwaInstall, isPwaInstalled, requestPwaInstall } from '../pwa/pwaInstall'

const isIosDevice = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent)

export default function PwaInstallCard() {
  const [installed, setInstalled] = useState(isPwaInstalled)
  const [canInstall, setCanInstall] = useState(canPromptPwaInstall)
  const [installing, setInstalling] = useState(false)
  const [online, setOnline] = useState(window.navigator.onLine)
  const isIos = useMemo(isIosDevice, [])

  useEffect(() => {
    const updateInstallState = () => {
      setInstalled(isPwaInstalled())
      setCanInstall(canPromptPwaInstall())
    }
    const updateConnection = () => setOnline(window.navigator.onLine)

    window.addEventListener('meu-real:pwa-install-state', updateInstallState)
    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)

    return () => {
      window.removeEventListener('meu-real:pwa-install-state', updateInstallState)
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
    }
  }, [])

  const handleInstall = async () => {
    setInstalling(true)
    try {
      const outcome = await requestPwaInstall()
      if (outcome === 'accepted') setInstalled(true)
    } finally {
      setInstalling(false)
      setCanInstall(canPromptPwaInstall())
    }
  }

  return (
    <SummarySection
      startClosed
      id="aplicativo"
      icon={Smartphone}
      title="Aplicativo"
      summary={installed ? 'Instalado neste aparelho' : 'Instalar no aparelho'}
      help={online ? 'Abre em tela cheia, como um aplicativo.' : 'Você está sem conexão.'}
    >
      <div className="rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-3">
        {installed ? (
          <div className="flex items-center gap-2 text-sm font-semibold text-[--success-text]">
            <CheckCircle2 size={16} />
            Aplicativo instalado neste dispositivo
          </div>
        ) : canInstall ? (
          <Button
            variant="primary"
            fullWidth
            icon={<Download size={15} />}
            loading={installing}
            onClick={handleInstall}
          >
            Instalar aplicativo
          </Button>
        ) : isIos ? (
          <div className="flex items-start gap-2.5">
            <Share2 size={17} className="mt-0.5 flex-shrink-0 text-[--brand-600]" />
            <p className="text-xs leading-relaxed text-[--text-secondary]">
              No Safari, toque em <strong>Compartilhar</strong> e depois em{' '}
              <strong>Adicionar à Tela de Início</strong>.
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-2.5">
            <Download size={17} className="mt-0.5 flex-shrink-0 text-[--brand-600]" />
            <p className="text-xs leading-relaxed text-[--text-secondary]">
              Abra o menu do navegador e escolha <strong>Instalar aplicativo</strong>.
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="flex items-center gap-2 text-xs text-[--text-tertiary]">
          <ShieldCheck size={14} className="text-[--brand-500]" />
          Seus dados financeiros não ficam salvos neste aparelho
        </div>
        <div className="flex items-center gap-2 text-xs text-[--text-tertiary]">
          <WifiOff size={14} className="text-[--brand-500]" />
          Modo offline seguro e limitado
        </div>
      </div>
    </SummarySection>
  )
}
