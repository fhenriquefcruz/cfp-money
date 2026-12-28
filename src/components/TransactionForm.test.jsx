import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TransactionForm from './TransactionForm'

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { uid: 'e2e-test-user' } }),
}))

vi.mock('../services/transactionAttachments', () => ({
  ATTACHMENT_ACCEPT: '.pdf,.png,.jpg,.xlsx,.csv,.docx',
  ATTACHMENTS_PER_TRANSACTION: 6,
  validateReceiptFile: () => ({ name: 'comprovante.pdf', size: 5, contentType: 'application/pdf' }),
  uploadTransactionAttachment: vi.fn().mockResolvedValue({ id: 'receipt-one' }),
}))

const appMocks = vi.hoisted(() => ({
  createTransaction: vi.fn(),
  editTransaction: vi.fn(),
  addTransactionBatch: vi.fn(),
  createCreditCard: vi.fn(),
  showNotification: vi.fn(),
  creditCards: [],
}))

vi.mock('../contexts/AppContext', () => ({
  useTransactions: () => ({
    createTransaction: appMocks.createTransaction,
    editTransaction: appMocks.editTransaction,
    addTransactionBatch: appMocks.addTransactionBatch,
  }),
  useNotifications: () => ({
    showNotification: appMocks.showNotification,
  }),
  useCreditCards: () => ({
    creditCards: appMocks.creditCards,
    createCreditCard: appMocks.createCreditCard,
  }),
  useGoals: () => ({
    goals: [{ id: 'goal-reserve', name: 'Reserva de emergência', emoji: '🛟' }],
  }),
  useCategories: () => ({
    categories: [
      {
        id: 'food',
        name: 'Alimentação',
        type: 'expense',
        icon: '🍽️',
        color: '#c49d6b',
      },
      {
        id: 'fuel',
        name: 'Combustível',
        type: 'expense',
        icon: '⛽',
        color: '#f59e0b',
      },
      {
        id: 'ride',
        name: 'Transporte por aplicativo',
        type: 'expense',
        icon: '🚕',
        color: '#3b82f6',
      },
    ],
  }),
}))

beforeEach(() => {
  Object.values(appMocks).forEach((mock) => {
    if (typeof mock?.mockClear === 'function') mock.mockClear()
  })
  appMocks.creditCards = []
  appMocks.createCreditCard.mockResolvedValue('new-card')
})

describe('TransactionForm progressive disclosure', () => {
  it('mantém opções avançadas ocultas em um novo lançamento simples', () => {
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)

    const advancedButton = screen.getByRole('button', { name: /mais opções/i })

    expect(advancedButton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Vencimento (opcional)')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Observações')).not.toBeInTheDocument()

    fireEvent.click(advancedButton)

    expect(advancedButton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByLabelText('Vencimento (opcional)')).toBeInTheDocument()
    expect(screen.getByLabelText('Observações')).toBeInTheDocument()
    expect(screen.getByText('Despesa fixa — repetir mensalmente')).toBeInTheDocument()
  })

  it('abre opções avançadas automaticamente ao editar uma transação que já usa esses campos', () => {
    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={{
          id: 'tx-existing',
          type: 'expense',
          amount: 180,
          description: 'Conta recorrente',
          categoryId: 'food',
          categoryName: 'Alimentação',
          date: '2026-09-25',
          dueDate: '2026-09-30',
          paymentMethod: 'pix',
          notes: 'Conferir comprovante',
          isRecurring: false,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: /mais opções/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByLabelText('Vencimento (opcional)')).toHaveValue('2026-09-30')
    expect(screen.getByLabelText('Observações')).toHaveValue('Conferir comprovante')
  })
})

describe('TransactionForm category review', () => {
  it('permite aplicar uma sugestão somente com confirmação do usuário', () => {
    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={{
          id: 'tx-uber',
          type: 'expense',
          amount: 45,
          description: 'Uber centro',
          categoryId: 'fuel',
          categoryName: 'Combustível',
          date: '2026-09-25',
          paymentMethod: 'pix',
        }}
      />,
    )

    const suggestion = screen.getByRole('button', {
      name: /Aplicar sugestão: Transporte por aplicativo/i,
    })
    const rideCategory = screen
      .getAllByRole('button', { name: /Transporte por aplicativo/i })
      .find((button) => button.hasAttribute('aria-pressed'))

    expect(rideCategory).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(suggestion)
    expect(rideCategory).toHaveAttribute('aria-pressed', 'true')
    expect(appMocks.editTransaction).not.toHaveBeenCalled()
  })
})

describe('TransactionForm savings destinations', () => {
  it('exige destino e persiste movimento, instituição e meta', async () => {
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)

    fireEvent.click(screen.getByRole('button', { name: 'Poupança' }))
    fireEvent.change(screen.getByLabelText(/Valor/), { target: { value: '50000' } })

    fireEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }))
    expect(screen.getByText('Informe onde este dinheiro está guardado')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Onde está guardado?'), {
      target: { value: 'Caixinha Reserva' },
    })
    fireEvent.change(screen.getByLabelText('Instituição (opcional)'), {
      target: { value: 'Nubank' },
    })
    fireEvent.change(screen.getByLabelText('Vincular a uma meta (opcional)'), {
      target: { value: 'goal-reserve' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }))

    await vi.waitFor(() => expect(appMocks.createTransaction).toHaveBeenCalledTimes(1))
    expect(appMocks.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        isSavings: true,
        savingsMovement: 'deposit',
        savingsDestination: 'Caixinha Reserva',
        savingsInstitution: 'Nubank',
        goalId: 'goal-reserve',
        amount: 500,
      }),
    )
  })
})

describe('TransactionForm savings presets', () => {
  it('abre diretamente como retirada com destino, instituição e meta pré-preenchidos', () => {
    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={null}
        initialType="savings"
        initialSavingsMovement="withdrawal"
        initialSavingsDestination="Caixinha Reserva"
        initialSavingsInstitution="Nubank"
        initialGoalId="goal-reserve"
      />,
    )

    expect(screen.getByRole('button', { name: 'Poupança' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Retirar' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Onde está guardado?')).toHaveValue('Caixinha Reserva')
    expect(screen.getByLabelText('Instituição (opcional)')).toHaveValue('Nubank')
    expect(screen.getByLabelText('Vincular a uma meta (opcional)')).toHaveValue('goal-reserve')
    expect(screen.getByRole('button', { name: 'Registrar retirada' })).toBeInTheDocument()
  })
})

describe('TransactionForm savings editing', () => {
  it('edita destino, instituição e meta de uma reserva existente', async () => {
    const onClose = vi.fn()
    render(
      <TransactionForm
        isOpen
        onClose={onClose}
        transaction={{
          id: 'saving-existing',
          type: 'income',
          isSavings: true,
          savingsMovement: 'deposit',
          savingsDestination: 'Reserva antiga',
          savingsInstitution: 'Banco A',
          goalId: '',
          amount: 900,
          description: 'Aporte legado',
          categoryId: '_savings',
          categoryName: 'Poupança',
          date: '2026-10-02',
          paymentMethod: 'pix',
        }}
      />,
    )

    expect(screen.getByRole('button', { name: 'Poupança' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Onde está guardado?')).toHaveValue('Reserva antiga')

    fireEvent.change(screen.getByLabelText('Onde está guardado?'), {
      target: { value: 'Reserva de emergência' },
    })
    fireEvent.change(screen.getByLabelText('Instituição (opcional)'), {
      target: { value: 'Banco B' },
    })
    fireEvent.change(screen.getByLabelText('Vincular a uma meta (opcional)'), {
      target: { value: 'goal-reserve' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await vi.waitFor(() => expect(appMocks.editTransaction).toHaveBeenCalledTimes(1))
    expect(appMocks.editTransaction).toHaveBeenCalledWith(
      'saving-existing',
      expect.objectContaining({
        isSavings: true,
        savingsMovement: 'deposit',
        savingsDestination: 'Reserva de emergência',
        savingsInstitution: 'Banco B',
        goalId: 'goal-reserve',
        amount: 900,
      }),
    )
  })
})

describe('TransactionForm credit card integration', () => {
  const nubank = {
    id: 'nubank',
    name: 'Nubank',
    last4: '1234',
    closingDay: 24,
    dueDay: 1,
    active: true,
  }

  it('cadastra o cartão no lançamento e distribui a compra nos três vencimentos mensais', async () => {
    appMocks.createCreditCard.mockImplementation(async (card) => {
      appMocks.creditCards = [{ ...card, id: 'bike-card' }]
      return 'bike-card'
    })

    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)
    fireEvent.change(screen.getByLabelText(/Valor/), { target: { value: '90000' } })
    fireEvent.click(screen.getByRole('button', { name: /Alimentação/i }))
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Pagamento'), {
      target: { value: 'credit_card' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar um cartão meu' }))
    expect(screen.getByText('Identifique este cartão')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nome do cartão'), { target: { value: 'Cartão Bike' } })
    fireEvent.change(screen.getByLabelText('Fecha dia'), { target: { value: '24' } })
    fireEvent.change(screen.getByLabelText('Vence dia'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e usar cartão' }))

    await vi.waitFor(() => expect(screen.getByLabelText('Qual cartão?')).toHaveValue('bike-card'))
    expect(appMocks.createCreditCard).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Cartão Bike', closingDay: 24, dueDay: 5 }),
    )

    expect(screen.getByText(/com pagamento em 05\/01\/2027/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), {
      target: { value: '2026-12-05' },
    })
    expect(screen.getByText(/com pagamento em 05\/12\/2026/)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Parcelado'))
    fireEvent.change(screen.getByLabelText('Número de parcelas'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar 3 parcelas' }))

    await vi.waitFor(() => expect(appMocks.addTransactionBatch).toHaveBeenCalledTimes(1))
    const installments = appMocks.addTransactionBatch.mock.calls[0][0]
    const parcel = { cardMode: 'direct', invoiceMonth: undefined, amount: 300, cardId: 'bike-card' }
    expect(
      installments.map(({ dueDate, date, cardMode, invoiceMonth, amount, cardId }) => ({
        dueDate,
        date,
        cardMode,
        invoiceMonth,
        amount,
        cardId,
      })),
    ).toEqual([
      { ...parcel, dueDate: '2026-12-05', date: '2026-12-05' },
      { ...parcel, dueDate: '2027-01-05', date: '2027-01-05' },
      { ...parcel, dueDate: '2027-02-05', date: '2027-02-05' },
    ])
  })

  it('compra no cartão de outra pessoa dispensa cadastro e entra no mês do pagamento', async () => {
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)
    fireEvent.change(screen.getByLabelText(/Valor/), { target: { value: '25000' } })
    fireEvent.click(screen.getByRole('button', { name: /Alimentação/i }))
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-20' } })
    fireEvent.change(screen.getByLabelText('Pagamento'), { target: { value: 'credit_card' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByText('Informe o dia em que você vai pagar')).toBeInTheDocument()
    expect(appMocks.createTransaction).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), {
      target: { value: '2027-01-10' },
    })
    fireEvent.change(screen.getByLabelText('De quem é o cartão? (opcional)'), {
      target: { value: 'Cartão da Ana' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await vi.waitFor(() => expect(appMocks.createTransaction).toHaveBeenCalledTimes(1))
    const [saved] = appMocks.createTransaction.mock.calls[0]
    expect(saved).toMatchObject({
      amount: 250,
      date: '2027-01-10',
      dueDate: '2027-01-10',
      purchaseDate: '2026-12-20',
      cardMode: 'direct',
      cardId: '',
      cardName: 'Cartão da Ana',
    })
    expect(saved).not.toHaveProperty('invoiceMonth')
  })

  it('escolher o cartão depois não apaga a data de pagamento digitada', () => {
    appMocks.creditCards = [nubank]
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-20' } })
    fireEvent.change(screen.getByLabelText('Pagamento'), { target: { value: 'credit_card' } })
    fireEvent.change(screen.getByLabelText('Qual cartão?'), { target: { value: 'nubank' } })
    expect(screen.getByLabelText('Quando você vai pagar?')).toHaveValue('2027-01-01')

    fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), {
      target: { value: '2027-01-10' },
    })
    fireEvent.change(screen.getByLabelText('Qual cartão?'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Qual cartão?'), { target: { value: 'nubank' } })
    expect(screen.getByLabelText('Quando você vai pagar?')).toHaveValue('2027-01-10')
  })

  it('compra antiga em fatura sai dela ao virar compra sem cartão cadastrado', async () => {
    appMocks.creditCards = [nubank]
    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={{
          id: 'old-invoice',
          type: 'expense',
          amount: 80,
          categoryId: 'food',
          date: '2026-11-01',
          purchaseDate: '2026-10-20',
          dueDate: '2026-11-01',
          invoiceMonth: '2026-11',
          paymentMethod: 'credit_card',
          isCreditPurchase: true,
          cardId: 'nubank',
        }}
      />,
    )
    fireEvent.change(screen.getByLabelText('Qual cartão?'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), {
      target: { value: '2026-12-05' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await vi.waitFor(() => expect(appMocks.editTransaction).toHaveBeenCalledTimes(1))
    expect(appMocks.editTransaction).toHaveBeenCalledWith(
      'old-invoice',
      expect.objectContaining({
        cardMode: 'direct',
        cardId: '',
        invoiceMonth: '',
        dueDate: '2026-12-05',
      }),
    )
  })

  describe('edição de compras antigas', () => {
    const legacy = {
      id: 'legacy',
      type: 'expense',
      amount: 80,
      description: 'Compra',
      categoryId: 'food',
      date: '2026-12-07',
      paymentMethod: 'credit_card',
    }
    const edit = (transaction) =>
      render(<TransactionForm isOpen onClose={vi.fn()} transaction={transaction} />)
    const save = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
      await vi.waitFor(() => expect(appMocks.editTransaction).toHaveBeenCalledTimes(1))
      return appMocks.editTransaction.mock.calls[0][1]
    }

    it('sem cartão: corrigir a descrição não inventa data nem muda o vínculo', async () => {
      appMocks.creditCards = [nubank]
      edit(legacy)
      fireEvent.change(screen.getByRole('textbox', { name: 'Descrição' }), {
        target: { value: 'Mercado' },
      })
      const data = await save()
      expect(data.description).toBe('Mercado')
      for (const field of ['cardMode', 'dueDate', 'cardId', 'date', 'isCreditPurchase'])
        expect(data).not.toHaveProperty(field)
    })

    it('sem cartão: escolher o cartão preserva a data digitada', async () => {
      appMocks.creditCards = [nubank]
      edit(legacy)
      fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), {
        target: { value: '2027-01-22' },
      })
      fireEvent.change(screen.getByLabelText('Qual cartão?'), { target: { value: 'nubank' } })
      expect(await save()).toMatchObject({
        cardId: 'nubank',
        cardMode: 'direct',
        dueDate: '2027-01-22',
      })
    })

    it('cartão excluído: a nova data leva junto o mês da fatura', async () => {
      edit({
        ...legacy,
        cardId: 'gone',
        cardName: 'Antigo',
        cardClosingDay: 5,
        cardDueDay: 12,
        isCreditPurchase: true,
        date: '2027-01-12',
        purchaseDate: '2026-12-07',
        dueDate: '2027-01-12',
        invoiceMonth: '2027-01',
      })
      expect(screen.getByRole('option', { name: 'Antigo (inativo)' })).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('Quando você vai pagar?'), {
        target: { value: '2027-02-10' },
      })
      expect(await save()).toMatchObject({
        cardId: 'gone',
        dueDate: '2027-02-10',
        invoiceMonth: '2027-02',
      })
    })

    it('não oferece parcelar ao editar e limpa o cartão ao trocar para Pix', async () => {
      edit({
        ...legacy,
        cardMode: 'direct',
        cardId: '',
        cardName: 'Cartão da Ana',
        dueDate: '2027-01-10',
        isCreditPurchase: true,
      })
      expect(screen.queryByLabelText('Parcelado')).not.toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('Pagamento'), { target: { value: 'pix' } })
      expect(await save()).toMatchObject({ cardMode: '', cardName: '', isCreditPurchase: false })
    })
  })

  it('recorrência com data sugerida não repete nem pula mês', async () => {
    appMocks.creditCards = [{ ...nubank, closingDay: 28, dueDay: 5 }]
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)
    fireEvent.change(screen.getByLabelText(/Valor/), { target: { value: '1000' } })
    fireEvent.click(screen.getByRole('button', { name: /Alimentação/i }))
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2027-01-30' } })
    fireEvent.change(screen.getByLabelText('Pagamento'), { target: { value: 'credit_card' } })
    fireEvent.change(screen.getByLabelText('Qual cartão?'), { target: { value: 'nubank' } })
    fireEvent.click(screen.getByRole('button', { name: /Mais opções/i }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Recorrente|Repetir/i }))
    const submit = screen.getByRole('button', { name: /Criar \d+ meses/ })
    fireEvent.click(submit)
    fireEvent.click(submit)
    await vi.waitFor(() => expect(appMocks.addTransactionBatch).toHaveBeenCalledTimes(1))
    expect(
      appMocks.addTransactionBatch.mock.calls[0][0].slice(0, 4).map((item) => item.dueDate),
    ).toEqual(['2027-03-05', '2027-04-05', '2027-05-05', '2027-06-05'])
  })

  it('abre uma nova compra com o cartão já selecionado na visão de faturas', () => {
    appMocks.creditCards = [nubank]

    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={null}
        initialPaymentMethod="credit_card"
        initialCardId="nubank"
      />,
    )

    expect(screen.getByLabelText('Pagamento')).toHaveValue('credit_card')
    expect(screen.getByLabelText('Qual cartão?')).toHaveValue('nubank')
  })

  it('não solicita dia de fechamento ao criar transação no cartão cadastrado', () => {
    appMocks.creditCards = [
      { id: 'nubank', name: 'Nubank', closingDay: 24, dueDay: 1, active: true },
    ]
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)
    fireEvent.change(screen.getByLabelText('Pagamento'), {
      target: { value: 'credit_card' },
    })
    expect(screen.getByLabelText('Qual cartão?')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Qual cartão?'), {
      target: { value: 'nubank' },
    })
    expect(screen.queryByLabelText('Dia de fechamento da fatura')).not.toBeInTheDocument()
    expect(screen.getByText(/Sugerimos o vencimento do cartão Nubank/)).toBeInTheDocument()
  })

  it('estrutura uma transação antiga vinculada ao cartão ao salvar a edição', async () => {
    appMocks.creditCards = [nubank]

    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={{
          id: 'legacy-card',
          type: 'expense',
          amount: 180,
          description: 'Compra antiga',
          categoryId: 'food',
          categoryName: 'Alimentação',
          date: '2026-10-20',
          paymentMethod: 'credit_card',
          cardId: 'nubank',
        }}
      />,
    )

    expect(screen.getByLabelText('Qual cartão?')).toHaveValue('nubank')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await vi.waitFor(() => expect(appMocks.editTransaction).toHaveBeenCalledTimes(1))
    expect(appMocks.editTransaction).toHaveBeenCalledWith(
      'legacy-card',
      expect.objectContaining({
        paymentMethod: 'credit_card',
        isCreditPurchase: true,
        cardId: 'nubank',
        cardName: 'Nubank',
        purchaseDate: '2026-10-20',
        dueDate: '2026-11-01',
        invoiceMonth: '2026-11',
      }),
    )
  })

  it('estrutura cada mês de uma despesa recorrente feita no cartão', async () => {
    appMocks.creditCards = [nubank]

    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)

    fireEvent.change(screen.getByLabelText(/Valor/), { target: { value: '12000' } })
    fireEvent.click(screen.getByRole('button', { name: /Alimentação/i }))
    fireEvent.change(screen.getByLabelText('Pagamento'), {
      target: { value: 'credit_card' },
    })
    fireEvent.change(screen.getByLabelText('Qual cartão?'), {
      target: { value: 'nubank' },
    })

    fireEvent.click(screen.getByRole('button', { name: /mais opções/i }))
    fireEvent.click(screen.getByText('Despesa fixa — repetir mensalmente'))

    fireEvent.click(screen.getByRole('button', { name: /Criar 12 meses/i }))

    await vi.waitFor(() => expect(appMocks.addTransactionBatch).toHaveBeenCalledTimes(1))
    const items = appMocks.addTransactionBatch.mock.calls[0][0]

    expect(items).toHaveLength(12)
    expect(items[0]).toMatchObject({
      paymentMethod: 'credit_card',
      isCreditPurchase: true,
      cardId: 'nubank',
      recurringNum: 1,
      recurringOf: 12,
    })
    expect(
      items.every((item) => item.cardMode === 'direct' && item.dueDate && !item.invoiceMonth),
    ).toBe(true)
  })

  const openInstallments = () => {
    appMocks.creditCards = [nubank]
    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={null}
        initialPaymentMethod="credit_card"
        initialCardId="nubank"
      />,
    )
    fireEvent.change(screen.getByLabelText(/^Valor/), { target: { value: '30000' } })
    fireEvent.click(screen.getByRole('button', { name: /Alimentação/i }))
    fireEvent.change(screen.getByLabelText('Data da compra'), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByLabelText('Parcelado'))
    fireEvent.change(screen.getByLabelText('Número de parcelas'), { target: { value: '3' } })
  }

  it('salva valor e data próprios de cada parcela', async () => {
    openInstallments()
    fireEvent.change(screen.getByLabelText('Valor da parcela 2'), { target: { value: '15050' } })
    fireEvent.change(screen.getByLabelText('Data de pagamento da parcela 3'), {
      target: { value: '2027-03-20' },
    })
    expect(screen.getByText(/O valor informado foi R\$\s300,00; vale a soma/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Criar 3 parcelas' }))

    await vi.waitFor(() => expect(appMocks.addTransactionBatch).toHaveBeenCalledTimes(1))
    const items = appMocks.addTransactionBatch.mock.calls[0][0]
    expect(items.map(({ amount, dueDate }) => [amount, dueDate])).toEqual([
      [100, '2027-01-01'],
      [150.5, '2027-02-01'],
      [100, '2027-03-20'],
    ])
    expect(items.every((item) => item.originalAmount === 350.5)).toBe(true)
  })

  it('recusa parcela sem valor ou anterior à compra e refaz a sugestão ao mudar a compra', () => {
    openInstallments()
    const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Criar 3 parcelas' }))

    fireEvent.change(screen.getByLabelText('Valor da parcela 1'), { target: { value: '' } })
    submit()
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o valor da parcela 1')

    fireEvent.change(screen.getByLabelText('Valor da parcela 1'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Data de pagamento da parcela 2'), {
      target: { value: '2026-12-09' },
    })
    submit()
    expect(screen.getByRole('alert')).toHaveTextContent('na parcela 2 uma data')
    expect(appMocks.addTransactionBatch).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(/^Valor\b(?! da)/), { target: { value: '60000' } })
    expect(screen.getByLabelText('Valor da parcela 1')).toHaveValue('200,00')
    expect(screen.getByLabelText('Data de pagamento da parcela 2')).toHaveValue('2027-02-01')
  })

  it('editar uma parcela não a devolve para a fatura nem altera a série', async () => {
    appMocks.creditCards = [nubank]
    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={{
          id: 'parcel',
          type: 'expense',
          amount: 100,
          description: 'Bike',
          categoryId: 'food',
          date: '2027-01-15',
          dueDate: '2027-01-15',
          purchaseDate: '2026-12-10',
          paymentMethod: 'credit_card',
          isCreditPurchase: true,
          cardId: 'nubank',
          cardMode: 'direct',
          isInstallment: true,
          installmentNum: 1,
          installmentOf: 3,
        }}
      />,
    )
    expect(screen.getByLabelText('Quando você vai pagar?')).toHaveValue('2027-01-15')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await vi.waitFor(() => expect(appMocks.editTransaction).toHaveBeenCalledTimes(1))
    const [, data] = appMocks.editTransaction.mock.calls[0]
    expect(data).toMatchObject({ cardMode: 'direct', date: '2027-01-15', dueDate: '2027-01-15' })
    for (const field of ['invoiceMonth', 'installmentNum', 'originalAmount', 'paymentStatus']) {
      expect(data).not.toHaveProperty(field)
    }
  })

  it('preserva cardId legado mesmo quando o método salvo está inconsistente', async () => {
    appMocks.creditCards = [nubank]

    render(
      <TransactionForm
        isOpen
        onClose={vi.fn()}
        transaction={{
          id: 'legacy-card-method',
          type: 'expense',
          amount: 220,
          description: 'Compra antiga com vínculo',
          categoryId: 'food',
          categoryName: 'Alimentação',
          date: '2026-10-20',
          paymentMethod: 'pix',
          cardId: 'nubank',
        }}
      />,
    )

    expect(screen.getByLabelText('Pagamento')).toHaveValue('credit_card')
    expect(screen.getByLabelText('Qual cartão?')).toHaveValue('nubank')

    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await vi.waitFor(() => expect(appMocks.editTransaction).toHaveBeenCalledTimes(1))
    expect(appMocks.editTransaction).toHaveBeenCalledWith(
      'legacy-card-method',
      expect.objectContaining({
        paymentMethod: 'credit_card',
        cardId: 'nubank',
        isCreditPurchase: true,
        invoiceMonth: '2026-11',
      }),
    )
  })
})

describe('TransactionForm: comprovantes opcionais', () => {
  it('permite selecionar e remover arquivos sem exigir anexo', () => {
    render(<TransactionForm isOpen onClose={vi.fn()} transaction={null} />)
    const picker = screen.getByLabelText('Selecionar comprovantes da transação')
    expect(picker).toHaveAttribute('accept')
    const file = new File(['pdf'], 'comprovante.pdf', { type: 'application/pdf' })
    fireEvent.change(picker, { target: { files: [file] } })
    expect(screen.getByText('comprovante.pdf')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remover comprovante.pdf' }))
    expect(screen.queryByText('comprovante.pdf')).not.toBeInTheDocument()
  })
})

vi.mock('../contexts/AccountsContext', () => ({
  useAccounts: () => ({
    accounts: [
      { id: 'demo', name: 'Conta fictícia', archived: false },
      { id: 'old', name: 'Conta arquivada', archived: true },
    ],
  }),
}))

it('permite vínculo opcional e confirmação individual, sem oferecer conta arquivada', () => {
  render(<TransactionForm isOpen onClose={vi.fn()} initialType="income" />)
  const account = screen.getByLabelText('Conta vinculada (opcional)')
  expect(account).toHaveValue('')
  expect(screen.queryByRole('option', { name: 'Conta arquivada' })).not.toBeInTheDocument()
  fireEvent.change(account, { target: { value: 'demo' } })
  fireEvent.change(screen.getByLabelText('Já foi recebido?'), {
    target: { value: 'confirmed' },
  })
  expect(screen.getByLabelText('Já foi recebido?')).toHaveValue('confirmed')
  fireEvent.change(account, { target: { value: '' } })
  expect(account).toHaveValue('')
})

it('salva confirmação de receita legada somente após escolha explícita', async () => {
  render(
    <TransactionForm
      isOpen
      onClose={vi.fn()}
      transaction={{
        id: 'legacy-demo',
        type: 'income',
        amount: 12,
        date: '2026-01-01',
        categoryId: 'food',
        paymentMethod: 'pix',
      }}
    />,
  )
  expect(screen.getByLabelText('Já foi recebido?')).toHaveValue('unchanged')
  expect(screen.getByRole('option', { name: /Não confirmado/ })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Conta vinculada (opcional)'), {
    target: { value: 'demo' },
  })
  fireEvent.change(screen.getByLabelText('Já foi recebido?'), {
    target: { value: 'confirmed' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(appMocks.editTransaction).toHaveBeenCalledWith(
    'legacy-demo',
    expect.objectContaining({ accountId: 'demo', paymentStatus: 'paid', isPaid: true }),
  )
})

it('trocar despesa no cartão por receita deixa de tratar o lançamento como cartão', () => {
  render(<TransactionForm isOpen onClose={vi.fn()} initialType="expense" />)
  const payment = screen.getByLabelText('Pagamento')
  fireEvent.change(payment, { target: { value: 'credit_card' } })
  expect(screen.queryByLabelText('Conta vinculada (opcional)')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Receita' }))
  expect(screen.getByLabelText('Pagamento')).toHaveValue('pix')
  expect(screen.getByLabelText('Conta vinculada (opcional)')).toBeInTheDocument()
})
