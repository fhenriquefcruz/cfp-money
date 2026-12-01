import React from 'react'
import { Link } from 'react-router-dom'
import '../styles/landing.css'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Layers3,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react'

const installments = [
  { month: 'Dezembro', date: '05 dez', fraction: '1 de 3' },
  { month: 'Janeiro', date: '05 jan', fraction: '2 de 3' },
  { month: 'Fevereiro', date: '05 fev', fraction: '3 de 3' },
]

const benefits = [
  {
    icon: CalendarDays,
    eyebrow: 'Cada mês no lugar certo',
    title: 'Parcelas no mês do vencimento',
    description:
      'Registre uma compra uma vez. Cada parcela aparece na fatura e nos totais do mês em que vence.',
  },
  {
    icon: CreditCard,
    eyebrow: 'Sem perder o controle',
    title: 'Cartão e pagamento conectados',
    description:
      'Identifique o cartão usado, acompanhe a fatura e registre o pagamento no mesmo fluxo das transações.',
  },
  {
    icon: Layers3,
    eyebrow: 'Números com significado',
    title: 'Resultado, reservas e prioridades',
    description:
      'Veja o resultado do período, quanto foi poupado e o valor positivo que ainda não foi alocado.',
  },
]

function Brand() {
  return (
    <Link to="/" className="landing-brand" aria-label="Meu Real, início">
      <span className="landing-brand__symbol" aria-hidden="true">
        <TrendingUp size={21} strokeWidth={2.5} />
      </span>
      <span>Meu Real</span>
    </Link>
  )
}

function ProductPreview() {
  return (
    <div className="landing-preview" aria-label="Exemplo ilustrativo de uma compra parcelada">
      <div className="landing-preview__top">
        <span className="landing-preview__signal" aria-hidden="true" />
        <span>Como o Meu Real organiza</span>
        <span className="landing-preview__example">Exemplo ilustrativo</span>
      </div>
      <div className="landing-preview__body">
        <div className="landing-preview__purchase">
          <span className="landing-preview__purchase-icon" aria-hidden="true">
            <Wallet size={20} />
          </span>
          <div>
            <p className="landing-preview__overline">Compra registrada</p>
            <h2>Bicicleta</h2>
            <p>R$ 900,00 em 3 parcelas de R$ 300,00</p>
          </div>
          <span className="landing-preview__purchase-check" aria-hidden="true">
            <Check size={17} />
          </span>
        </div>

        <div className="landing-preview__rail" aria-hidden="true" />
        <p className="landing-preview__section-title">Cada fatura recebe sua parcela</p>
        <div className="landing-preview__installments">
          {installments.map(({ month, date, fraction }) => (
            <div key={month} className="landing-preview__installment">
              <span className="landing-preview__date">{date}</span>
              <div>
                <strong>{month}</strong>
                <span>{fraction} · vencimento dia 05</span>
              </div>
              <b>R$ 300,00</b>
            </div>
          ))}
        </div>
        <div className="landing-preview__note">
          <Sparkles size={17} aria-hidden="true" />
          <p>Os totais de cada mês consideram a parcela correspondente.</p>
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  return (
    <div className="landing-page">
      <div className="landing-page__glow" aria-hidden="true" />
      <header className="landing-header">
        <Brand />
        <nav aria-label="Navegação da apresentação">
          <a href="#recursos" className="landing-header__features">
            Recursos
          </a>
          <Link to="/entrar" className="landing-header__login">
            Entrar
          </Link>
          <Link to="/criar-conta" className="landing-button landing-button--small">
            Começar <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero__copy">
            <span className="landing-eyebrow">
              <span aria-hidden="true" /> Clareza para a vida financeira real
            </span>
            <h1 id="landing-title">
              Seu dinheiro faz mais sentido <em>quando cada mês conta.</em>
            </h1>
            <p className="landing-hero__description">
              Organize receitas, despesas e compras no cartão. Entenda o que vence agora, o que vem
              depois e como suas escolhas afetam cada período.
            </p>
            <div className="landing-hero__actions">
              <Link to="/criar-conta" className="landing-button">
                Criar minha conta <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/entrar" className="landing-quiet-link">
                Já tenho conta <ChevronRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <p className="landing-hero__assurance">
              <ShieldCheck size={17} aria-hidden="true" /> Você registra e controla. O Meu Real não
              movimenta seu dinheiro.
            </p>
          </div>
          <ProductPreview />
        </section>

        <section id="recursos" className="landing-benefits" aria-labelledby="benefits-title">
          <div className="landing-section-heading">
            <span className="landing-eyebrow">Feito para o seu dia a dia</span>
            <h2 id="benefits-title">Uma visão simples, mesmo quando a vida não é.</h2>
            <p>Do registro de uma compra ao planejamento dos próximos meses, tudo em contexto.</p>
          </div>
          <div className="landing-benefits__grid">
            {benefits.map(({ icon: Icon, eyebrow, title, description }) => (
              <article className="landing-benefit" key={title}>
                <span className="landing-benefit__icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                <p>{eyebrow}</p>
                <h3>{title}</h3>
                <span>{description}</span>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-final" aria-labelledby="landing-final-title">
          <div>
            <span className="landing-eyebrow">Seu próximo passo</span>
            <h2 id="landing-final-title">Comece pelo que você já sabe.</h2>
            <p>
              Registre sua primeira receita ou despesa. O restante ganha clareza a cada lançamento.
            </p>
          </div>
          <Link to="/criar-conta" className="landing-button landing-button--light">
            Começar agora <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <Brand />
        <span>Organização financeira pessoal, no seu ritmo.</span>
      </footer>
    </div>
  )
}
