const LIMIT = 3
const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0)
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (value) => currency.format(number(value))
const monthRoute = (month) => (month ? `/transactions?month=${month}` : '/transactions')

export function buildPriorities({
  paymentSummary = {},
  budgetAlerts = [],
  balance = 0,
  healthReport = {},
  spendingLeakReport = {},
  goals = [],
  categoryReviewCount = 0,
} = {}) {
  const priorities = []
  const alerts = Array.isArray(budgetAlerts) ? budgetAlerts : []
  const add = (id, area, level, weight, title, detail, actionLabel, to, source) =>
    priorities.push({ id, area, level, weight, title, detail, actionLabel, to, source })

  if (number(paymentSummary.overdueCount) > 0 && number(paymentSummary.overdueAmount) > 0) {
    const count = number(paymentSummary.overdueCount)
    add(
      'payments-overdue',
      'payments',
      'critical',
      100,
      'Regularize pagamentos atrasados',
      `${count} ${count === 1 ? 'pagamento soma' : 'pagamentos somam'} ${money(
        paymentSummary.overdueAmount,
      )} em atraso.`,
      'Revisar pagamentos',
      monthRoute(paymentSummary.overdueMonth),
      'payment',
    )
  }

  const overBudget = alerts
    .filter((item) => number(item.pct) > 100)
    .sort((a, b) => number(b.pct) - number(a.pct))[0]

  if (overBudget) {
    const name = overBudget.cat?.name || 'Uma categoria'
    const limit = number(overBudget.budget?.amount)
    const spent = number(overBudget.spent)
    add(
      `budget-over-${overBudget.budget?.categoryId || name}`,
      'budget',
      'critical',
      92,
      `${name} passou ${money(spent - limit)} do limite`,
      `Limite de ${money(limit)}, gasto de ${money(spent)}.`,
      'Revisar orçamento',
      '/budgets',
      'budget',
    )
  }

  if (number(balance) < 0) {
    add(
      'negative-balance',
      'balance',
      'critical',
      88,
      'Recupere o equilíbrio do período',
      `As despesas estão ${money(Math.abs(number(balance)))} acima das receitas.`,
      'Revisar transações',
      '/transactions',
      'health',
    )
  }

  if (
    number(paymentSummary.dueNext7DaysCount) > 0 &&
    number(paymentSummary.dueNext7DaysAmount) > 0
  ) {
    const count = number(paymentSummary.dueNext7DaysCount)
    add(
      'payments-due-soon',
      'payments',
      'warning',
      78,
      'Prepare os próximos vencimentos',
      `${count} ${count === 1 ? 'obrigação vence' : 'obrigações vencem'} nos próximos 7 dias, somando ${money(
        paymentSummary.dueNext7DaysAmount,
      )}.`,
      'Ver vencimentos',
      monthRoute(paymentSummary.dueMonth),
      'payment',
    )
  }

  const budgetAttention = alerts
    .filter((item) => number(item.pct) >= 70 && number(item.pct) <= 100)
    .sort((a, b) => number(b.pct) - number(a.pct))[0]

  if (budgetAttention) {
    const name = budgetAttention.cat?.name || 'Uma categoria'
    add(
      `budget-attention-${budgetAttention.budget?.categoryId || name}`,
      'budget',
      'warning',
      72,
      number(budgetAttention.pct) >= 100
        ? `${name} chegou ao limite`
        : `${name} está perto do limite`,
      `${Math.floor(number(budgetAttention.pct))}% do limite do mês já foi usado.`,
      'Acompanhar orçamento',
      '/budgets',
      'budget',
    )
  }

  // Com categoria por conferir, comparar categorias poderia apontar o gasto errado.
  const leak = spendingLeakReport?.findings?.find(
    (finding) => !categoryReviewCount || finding.type !== 'category_acceleration',
  )
  if (spendingLeakReport?.status === 'attention' && leak) {
    add(
      `leak-${leak.id}`,
      'spending',
      'warning',
      66,
      leak.title,
      leak.detail,
      leak.actionLabel || 'Revisar gastos',
      leak.to || '/transactions',
      'diagnostic',
    )
  }

  const health = healthReport?.nextAction
  if (health && healthReport.score !== null && number(health.missingPoints) > 0) {
    const areas = { budgets: 'budget' }
    const missing = number(health.missingPoints)
    add(
      `health-${health.id || 'next'}`,
      areas[health.id] || health.id || 'health',
      'opportunity',
      45 + Math.min(20, missing),
      `Para melhorar: ${health.label}`,
      `Melhorar este ponto soma até ${missing} ${missing === 1 ? 'ponto' : 'pontos'} à sua saúde financeira.`,
      health.actionLabel || 'Ver detalhes',
      health.to || '/transactions',
      'health',
    )
  }

  if ((!Array.isArray(goals) || !goals.length) && health?.id !== 'goals') {
    add(
      'goals-empty',
      'goals',
      'opportunity',
      38,
      'Defina uma meta financeira',
      'Uma meta ajuda a transformar sobra de caixa em um objetivo acompanhado.',
      'Criar meta',
      '/goals',
      'goals',
    )
  }

  const seen = new Set()
  const ordered = priorities
    .sort((a, b) => b.weight - a.weight)
    .filter((item) => !seen.has(item.area) && seen.add(item.area))

  return {
    priorities: ordered.slice(0, LIMIT),
    totalSignals: ordered.length,
    hasCritical: ordered.some((item) => item.level === 'critical'),
  }
}
