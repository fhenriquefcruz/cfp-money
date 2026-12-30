// "Salvar alterações" vira "Salvando alterações". Todo verbo no infinitivo aceita essa regra.
export function workingLabel(label) {
  return label.replace(/(^|\se\s)(\p{L}+[aei])r(?=\s|$)/gu, '$1$2ndo')
}
