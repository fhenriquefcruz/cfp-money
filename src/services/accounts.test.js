import { beforeEach, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  auth: { currentUser: { uid: 'alice' } },
  add: vi.fn(),
  update: vi.fn(),
  read: vi.fn(),
}))
vi.mock('./firebase', () => ({ db: {}, auth: state.auth }))
vi.mock('firebase/firestore', () => ({
  collection: (_db, ...parts) => parts.join('/'),
  doc: (parent, ...parts) =>
    typeof parent === 'string' ? [parent, ...parts].join('/') : parts.join('/'),
  getDocsFromServer: state.read,
  addDoc: state.add,
  updateDoc: state.update,
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  getDoc: async () => ({ exists: () => false }),
  getDocs: async (path) => ({
    docs:
      path === 'users/alice/accounts'
        ? [
            {
              id: 'acct-archived',
              data: () => ({ name: 'Conta fictícia', archived: true, initialBalanceCents: 0 }),
            },
          ]
        : [],
  }),
  query: (path) => path,
  where: () => ({}),
  setDoc: vi.fn(),
  writeBatch: vi.fn(),
}))
import { addAccount, archiveAccount, getAccounts, updateAccount } from './accounts'
import { exportSparkData } from './sparkPrivacy'

const fields = {
  name: 'Conta teste',
  type: 'cash',
  institution: '',
  color: '#3478c9',
  icon: 'banknote',
  initialBalanceCents: -123,
}
beforeEach(() => {
  vi.clearAllMocks()
  state.auth.currentUser = { uid: 'alice' }
  state.add.mockResolvedValue({ id: 'acct-1' })
  state.update.mockResolvedValue(undefined)
  state.read.mockResolvedValue({
    docs: [{ id: 'acct-1', data: () => ({ ...fields, id: 'stale', archived: true }) }],
  })
})

test('cria apenas na subcoleção do titular e usa timestamps do servidor', async () => {
  expect(await addAccount('alice', { ...fields, archived: true, id: 'fake' })).toEqual({
    ...fields,
    archived: false,
    id: 'acct-1',
  })
  expect(state.add).toHaveBeenCalledWith('users/alice/accounts', {
    ...fields,
    archived: false,
    createdAt: 'SERVER_TIMESTAMP',
    updatedAt: 'SERVER_TIMESTAMP',
  })
})
test('lista registros arquivados com ID canônico', async () => {
  expect(await getAccounts('alice')).toEqual([{ ...fields, id: 'acct-1', archived: true }])
  expect(state.read).toHaveBeenCalledWith('users/alice/accounts')
})
test('edita campos permitidos e arquiva sem excluir', async () => {
  await updateAccount('alice', 'acct-1', { ...fields, createdAt: 'fake', archived: true })
  expect(state.update).toHaveBeenNthCalledWith(1, 'users/alice/accounts/acct-1', {
    ...fields,
    updatedAt: 'SERVER_TIMESTAMP',
  })
  await archiveAccount('alice', 'acct-1')
  expect(state.update).toHaveBeenNthCalledWith(2, 'users/alice/accounts/acct-1', {
    archived: true,
    updatedAt: 'SERVER_TIMESTAMP',
  })
})
test('nega outro UID, ID com caminho e ausência de sessão antes de acessar o banco', async () => {
  await expect(getAccounts('bob')).rejects.toThrow()
  await expect(addAccount('bob', fields)).rejects.toThrow()
  await expect(updateAccount('alice', 'x/y', fields)).rejects.toThrow()
  state.auth.currentUser = null
  await expect(archiveAccount('alice', 'acct-1')).rejects.toThrow()
  expect(state.read).not.toHaveBeenCalled()
  expect(state.add).not.toHaveBeenCalled()
  expect(state.update).not.toHaveBeenCalled()
})
test('rejeita entrada inválida e não mascara falhas de rede', async () => {
  await expect(addAccount('alice', { ...fields, initialBalanceCents: 0.1 })).rejects.toThrow()
  expect(state.add).not.toHaveBeenCalled()
  state.read.mockRejectedValueOnce(new Error('offline'))
  await expect(getAccounts('alice')).rejects.toThrow('offline')
})
test('rejeita tipos não textuais antes de qualquer gravação', async () => {
  await expect(addAccount('alice', { ...fields, type: ['cash'] })).rejects.toThrow()
  await expect(addAccount('alice', { ...fields, institution: 123 })).rejects.toThrow()
  await expect(
    updateAccount('alice', 'acct-1', { ...fields, icon: ['banknote'] }),
  ).rejects.toThrow()
  expect(state.add).not.toHaveBeenCalled()
  expect(state.update).not.toHaveBeenCalled()
})
test('exportação Spark inclui conta arquivada e ID do documento', async () => {
  const result = await exportSparkData('alice')
  expect(result.collections.accounts).toEqual([
    { id: 'acct-archived', name: 'Conta fictícia', archived: true, initialBalanceCents: 0 },
  ])
  expect(result.collections.transactions).toEqual([])
})
