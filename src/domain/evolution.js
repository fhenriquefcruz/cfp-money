// Arredonda o topo da escala para um número redondo, com pouca folga.
export function niceTop(value) {
  if (!(value > 0)) return 100
  const power = 10 ** Math.floor(Math.log10(value))
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((step) => value <= step * power) * power
}

// Prepara os meses do gráfico: escala, gasto médio e os extremos, sem contar meses vazios.
export function buildEvolution(data = []) {
  const months = data.map((item) => ({ ...item, active: item.income > 0 || item.expenses > 0 }))
  const active = months.filter((item) => item.active)
  const spending = active.reduce((total, { expenses }) => total + expenses, 0)
  const ranked = [...active].sort((a, b) => a.balance - b.balance)
  const comparable = active.length > 2 && ranked[0].balance !== ranked.at(-1).balance

  return {
    months,
    top: niceTop(Math.max(0, ...months.map(({ income, expenses }) => Math.max(income, expenses)))),
    average: active.length ? Math.round((spending / active.length) * 100) / 100 : 0,
    bestKey: comparable ? ranked.at(-1).monthKey : '',
    worstKey: comparable ? ranked[0].monthKey : '',
  }
}
