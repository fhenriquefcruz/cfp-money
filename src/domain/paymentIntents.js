// Mantém a mesma chave enquanto a intenção não for confirmada: repetir uma ação
// após erro ou perda de resposta não pode criar uma segunda operação.
export function createIntentKeys() {
  const keys = new Map()

  return {
    get(signature) {
      if (!keys.has(signature)) keys.set(signature, crypto.randomUUID())
      return keys.get(signature)
    },
    clear: (signature) => keys.delete(signature),
  }
}
