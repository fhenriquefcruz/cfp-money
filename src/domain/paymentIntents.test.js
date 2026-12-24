import { expect, test } from 'vitest'
import { createIntentKeys } from './paymentIntents'

test('repete a chave até a confirmação e gera outra depois', () => {
  const intents = createIntentKeys()
  const first = intents.get('conta:paid:0')

  expect(first).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
  expect(intents.get('conta:paid:0')).toBe(first)
  expect(intents.get('conta:pending:0')).not.toBe(first)
  intents.clear('conta:paid:0')
  expect(intents.get('conta:paid:0')).not.toBe(first)
})
