import admin from 'firebase-admin'
import { readFileSync } from 'node:fs'

const serviceAccount = JSON.parse(readFileSync('./serviceAccountKey.json', 'utf8'))

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
})

const email = process.argv[2]
if (!email) {
  console.error('Uso: node scripts/set-admin.js email-da-conta')
  process.exit(1)
}

const user = await admin.auth().getUserByEmail(email)

await admin.auth().setCustomUserClaims(user.uid, {
  ...user.customClaims,
  admin: true,
})

console.log(`Admin concedido para ${email}`)
