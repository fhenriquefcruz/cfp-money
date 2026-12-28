export function normalizeAdminAction(data = {}) {
  const targetUid = String(data.targetUid || '').trim()
  const action = String(data.action || '').trim()

  if (!targetUid) throw new Error('Usuário de destino não informado.')
  if (action !== 'block' && action !== 'unblock') throw new Error('Ação administrativa inválida.')

  return { targetUid, action }
}

export function buildAdminAccessUpdate(command) {
  return { blocked: normalizeAdminAction(command).action === 'block' }
}
