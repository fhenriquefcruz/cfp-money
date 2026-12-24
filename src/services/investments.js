import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'

function investmentCollection(uid) {
  if (typeof uid !== 'string' || !uid || uid.includes('/') || auth.currentUser?.uid !== uid) {
    throw new Error('Acesso permitido somente ao titular autenticado.')
  }
  return collection(db, 'users', uid, 'investments')
}

function investmentDocument(uid, id) {
  if (typeof id !== 'string' || !id || id.includes('/')) throw new Error('Investimento inválido.')
  return doc(investmentCollection(uid), id)
}

export async function getInvestments(uid) {
  // Lista em cache incompleta não pode parecer uma carteira vazia.
  const snapshot = await getDocsFromServer(investmentCollection(uid))
  return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }))
}

export async function addInvestment(uid, fields) {
  const stored = { ...fields, schemaVersion: 1, revision: 0 }
  const { id } = await addDoc(investmentCollection(uid), {
    ...stored,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return { ...stored, id }
}

// A revisão impede que outro aparelho, ou a repetição do envio, some o mesmo aporte duas vezes.
export async function updateInvestment(uid, id, revision, changes) {
  const reference = investmentDocument(uid, id)
  await runTransaction(db, async (writer) => {
    const current = await writer.get(reference)
    if (!current.exists() || current.data().revision !== revision) {
      const error = new Error('Investimento alterado em outra aba ou aparelho.')
      error.userMessage =
        'Este investimento mudou em outra aba ou aparelho. Feche e confira os valores atuais.'
      throw error
    }
    writer.update(reference, {
      ...changes,
      revision: revision + 1,
      updatedAt: serverTimestamp(),
    })
  })
  return { ...changes, revision: revision + 1 }
}

export const deleteInvestment = (uid, id) => deleteDoc(investmentDocument(uid, id))
