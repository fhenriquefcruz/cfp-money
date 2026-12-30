// A bandeira está nos 6 primeiros números. Não há lista pública oficial de todas as faixas, sobretudo
// da Elo, então o palpite pode ser trocado no formulário. As faixas específicas vêm antes das largas.
const ELO =
  '401178-401179 431274 438935 451416 457393 457631-457632 504175 506699-506778 509000-509999 ' +
  '627780 636297 636368 650031-650033 650035-650051 650057-650081 650405-650439 650485-650538 ' +
  '650541-650598 650700-650718 650720-650727 650901-650978 651652-651704 655000-655019 655021-655058'

const NETWORKS = [
  ['elo', 'Elo', ELO],
  ['hipercard', 'Hipercard', '606282 384100-384199'],
  ['hiper', 'Hiper', '637095 637568 637599 637609 637612'],
  ['visa', 'Visa', '400000-499999'],
  ['mastercard', 'Mastercard', '510000-559999 222100-272099'],
  ['amex', 'American Express', '340000-349999 370000-379999'],
  ['diners', 'Diners Club', '300000-305999 360000-369999 380000-399999'],
  ['discover', 'Discover', '601100-601199 644000-649999'],
  ['jcb', 'JCB', '352800-358999'],
  ['unionpay', 'UnionPay', '620000-626999'],
].map(([id, name, ranges]) => ({
  id,
  name,
  ranges: ranges.split(' ').map((range) => range.split('-').map(Number)),
}))

export const NETWORK_OPTIONS = NETWORKS.map(({ id, name }) => ({ id, name }))

export const networkName = (id) => NETWORKS.find((network) => network.id === id)?.name || ''

export function detectNetwork(firstSix) {
  if (!/^\d{6}$/.test(firstSix)) return ''
  const number = Number(firstSix)
  const inside = ([start, end = start]) => number >= start && number <= end
  return NETWORKS.find(({ ranges }) => ranges.some(inside))?.id || ''
}
