import { CheckCircle2, ChevronRight, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from './ui'

export default function MonthAttentionCard({ items }) {
  return (
    <Card variant="elevated" className="dashboard-attention-card">
      <div>
        <div>
          <div className="dashboard-attention-card__title">
            <Zap size={15} />
            <h2>Leituras do mês</h2>
          </div>
          <p>O que mudou e onde vale agir.</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="dashboard-attention-card__empty">
          <div className="dashboard-attention-card__empty-icon">
            <CheckCircle2 size={17} />
          </div>
          <div>
            <p>Sem pressão relevante</p>
            <span>O período não apresenta desvios que exijam ação imediata.</span>
          </div>
        </div>
      ) : (
        <div className="dashboard-attention-card__list">
          {items.map(({ title, detail, to }) => (
            <Link key={title} to={to} className="dashboard-attention-card__item">
              <div className="dashboard-attention-card__item-icon">
                <Zap size={16} />
              </div>
              <div className="dashboard-attention-card__item-copy">
                <p>{title}</p>
                <span>{detail}</span>
                <strong>
                  Abrir
                  <ChevronRight size={11} />
                </strong>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  )
}
