import { expect, test } from 'vitest'
import { workingLabel } from './workingLabel'

test.each([
  ['Salvar alterações', 'Salvando alterações'],
  ['Excluir', 'Excluindo'],
  ['Criar 10 parcelas', 'Criando 10 parcelas'],
  ['Aceitar e entrar', 'Aceitando e entrando'],
  ['Revisar e vincular', 'Revisando e vinculando'],
  ['PDF', 'PDF'],
])('%s vira %s', (label, expected) => expect(workingLabel(label)).toBe(expected))
