import {
  addDoc,
  collection,
  doc,
  getDocsFromServer,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { normalizeAccountFields } from '../domain/accounts'

function accountCollection(uid) {
  if (typeof uid !== 'string' || !uid || uid.includes('/') || auth.currentUser?.uid !== uid) {
    throw new Error('Acesso permitido somente ao titular autenticado.')
  }
  return collection(db, 'users', uid, 'accounts')
}

function accountDocument(uid, id) {
  if (typeof id !== 'string' || !id || id.includes('/')) throw new Error('Conta inválida.')
  return doc(accountCollection(uid), id)
}

export async function getAccounts(uid) {
  // Não apresentar uma coleção em cache incompleta como lista vazia confirmada.
  const snapshot = await getDocsFromServer(accountCollection(uid))
  return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }))
}

export async function addAccount(uid, input) {
  const reference = accountCollection(uid)
  const fields = normalizeAccountFields(input)
  const result = await addDoc(reference, {
    ...fields,
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return { ...fields, archived: false, id: result.id }
}

export async function updateAccount(uid, id, input) {
  const reference = accountDocument(uid, id)
  const fields = normalizeAccountFields(input)
  await updateDoc(reference, { ...fields, updatedAt: serverTimestamp() })
  return fields
}

export async function archiveAccount(uid, id) {
  await updateDoc(accountDocument(uid, id), { archived: true, updatedAt: serverTimestamp() })
}
