// Ambiente de teste da conexão com assistentes: as mesmas consultas sobre dados inventados.
// Não recebe credencial do Google, então não tem como ler a conta de ninguém.
import { handleRequest } from './index.js'

const pad = (value) => String(value).padStart(2, '0')

export function demoData(now = new Date()) {
  const month = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}`
  const entry = (id, day, description, amount, categoryName, extra = {}) => ({
    id,
    type: 'expense',
    date: `${month}-${pad(day)}`,
    dueDate: `${month}-${pad(day)}`,
    description: `${description} (teste)`,
    amount,
    categoryName,
    paymentMethod: 'pix',
    paymentStatus: 'paid',
    isPaid: true,
    ...extra,
  })
  const pending = { paymentStatus: 'pending', isPaid: false }

  return {
    transactions: [
      entry('t1', 1, 'Salário', 5000, 'Salário', { type: 'income' }),
      entry('t2', 2, 'Mercado', 432.1, 'Alimentação'),
      entry('t3', 3, 'Farmácia', 67.9, 'Saúde'),
      entry('t4', 28, 'Aluguel', 1200, 'Moradia', pending),
      entry('t5', 28, 'Internet', 99.9, 'Moradia', pending),
    ],
    categories: [
      { id: 'r1', name: 'Salário', type: 'income' },
      ...['Alimentação', 'Lazer', 'Moradia', 'Saúde', 'Transporte'].map((name, index) => ({
        id: `d${index}`,
        name,
        type: 'expense',
      })),
    ],
    creditCards: [{ id: 'k1', name: 'Cartão de teste', closingDay: 5, dueDay: 12 }],
    invoiceEvents: [],
    accounts: [{ id: 'c1', name: 'Banco de teste', type: 'bank', initialBalanceCents: 100_000 }],
  }
}

// O cadastro responde como o de verdade, mas não guarda nada.
export const demoStore = (now) => {
  const { transactions, categories, creditCards } = demoData(now)
  return {
    demo: true,
    categories: async () => categories,
    creditCards: async () => creditCards,
    onDate: async (date) => transactions.filter((item) => item.date === date),
    createdSince: async () => 0,
    exists: async () => false,
    create: async () => true,
  }
}

export const handleDemo = (request, env, now) =>
  handleRequest(
    request,
    {
      API_KEY_SHA256: env.API_KEY_SHA256,
      WRITE_API_KEY_SHA256: env.WRITE_API_KEY_SHA256,
      LIMITER: env.LIMITER,
      FIREBASE_PROJECT_ID: 'teste',
      GOOGLE_CLIENT_EMAIL: 'teste',
      GOOGLE_PRIVATE_KEY: 'teste',
      PILOT_UID: 'teste',
    },
    async (_env, path) => demoData(now)[path.split('/').at(-1)],
    () => demoStore(now),
  )

export default { fetch: (request, env) => handleDemo(request, env) }
