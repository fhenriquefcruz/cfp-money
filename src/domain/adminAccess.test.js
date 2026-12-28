import { describe, expect, it } from 'vitest'
import { buildAdminAccessUpdate, normalizeAdminAction } from './adminAccess'

describe('adminAccess', () => {
  it('normaliza a ação e exige o usuário', () => {
    expect(normalizeAdminAction({ targetUid: ' ana ', action: 'block' })).toEqual({
      targetUid: 'ana',
      action: 'block',
    })
    expect(() => normalizeAdminAction({ action: 'block' })).toThrow(
      'Usuário de destino não informado.',
    )
    expect(() => normalizeAdminAction({ targetUid: 'ana', action: 'activate' })).toThrow(
      'Ação administrativa inválida.',
    )
  })

  it('bloqueia e desbloqueia sem alterar outros campos', () => {
    expect(buildAdminAccessUpdate({ targetUid: 'ana', action: 'block' })).toEqual({ blocked: true })
    expect(buildAdminAccessUpdate({ targetUid: 'ana', action: 'unblock' })).toEqual({
      blocked: false,
    })
  })
})
