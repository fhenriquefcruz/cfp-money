# Semântica financeira do Meu Real

## Objetivo

Este documento define as fórmulas e as datas usadas pelos cálculos financeiros do Meu Real. A regra principal é evitar que a mesma transação seja interpretada de formas diferentes entre Dashboard, Orçamentos, Money, Relatórios e Transações.

## Datas

### Data da compra ou movimentação original

Preserva quando a compra foi feita. Serve para o detalhe e para análises de comportamento de compra.

- compra estruturada no cartão: `purchaseDate`;
- demais transações: `date`;
- fallback legado: `dueDate` somente quando `date` não estiver disponível.

### Competência financeira do período

- compra parcelada: vencimento de cada parcela (`dueDate`); se ausente, `date`;
- compra estruturada no cartão: vencimento da fatura (`dueDate`); se ausente, `date`;
- demais transações: `date`, com `dueDate` apenas como fallback legado.

Receitas, despesas, resultado, gastos por categoria, orçamentos, Money, relatórios e a lista de Transações usam a mesma competência. Uma compra de R$ 1.200 em três parcelas com vencimentos em 05/12, 05/01 e 05/02 entra como R$ 400 em cada mês. A data original continua visível no detalhe.

### Data de vencimento / compromisso

É a data usada para obrigações financeiras e controle de pagamento.

- usa `dueDate` quando informado;
- fallback: `date`.

Usos:

- comprometido;
- a pagar;
- atrasados;
- próximos 7 dias;
- comparação mensal de compromissos.

### Data de pagamento

Campo `paidAt`.

É preenchido quando uma despesa manual é marcada como paga. Compras estruturadas no cartão usam a fatura e seus eventos de pagamento como fonte de verdade.

### Data de cadastro

Campo `createdAt`.

Serve apenas para auditoria e histórico de cadastro. Não participa de competência, orçamento ou score.

## Transações efetivas

Uma transação participa dos totais financeiros quando:

- não está cancelada;
- não está explicitamente marcada como transferência por `flowType='transfer'` ou `kind='transfer'`.

Transferências ainda não devem ser inferidas apenas pelo texto da descrição. A classificação explícita será ampliada em fase posterior.

## Fórmulas

### Receitas do período

Soma de transações efetivas com:

- `type='income'`;
- `isSavings !== true`;
- competência financeira dentro do período.

### Despesas do período

Soma de transações efetivas com:

- `type='expense'`;
- `isSavings !== true`;
- competência financeira dentro do período.

### Resultado do período

```
resultado = receitas - despesas
```

Não representa saldo bancário.

### Total reservado

Depósitos menos retiradas de todas as transações efetivas marcadas com `isSavings=true`.

### Poupado no período

Depósitos menos retiradas das transações `isSavings=true` dentro do período selecionado.

### Não alocado (na tela: "Sobra sem destino")

Parte positiva do resultado ainda não destinada a reservas: `max(0, resultado - max(0, poupado))`. É uma classificação do resultado registrado, não saldo bancário nem movimentação automática.

### Orçamento

Para cada categoria e mês:

```
gasto_orcamento = soma das despesas efetivas da categoria no mês de competência financeira
percentual = gasto_orcamento / limite * 100
excedente = max(0, gasto_orcamento - limite)
```

Compras parceladas entram no orçamento pelo vencimento de cada parcela.

O resumo de Orçamentos distingue:

- **Orçado:** soma dos limites configurados para o mês;
- **Gasto orçado:** despesas efetivas apenas das categorias que possuem limite no mês;
- **Disponível nos limites:** `max(0, orçado - gasto_orçado)`;
- **Gasto sem limite:** despesas efetivas do mês em categorias sem orçamento configurado;
- **Excedente total:** soma de `max(0, gasto_categoria - limite_categoria)` nas categorias orçadas. A tela diz quantas categorias passaram e o valor.

As somas são feitas em centavos: gastar exatamente o limite não é excedente.

O gasto total do mês é exibido separadamente para evitar a interpretação incorreta de que “gasto orçado” representa todas as despesas.

Cada categoria pode abrir os lançamentos que compõem o gasto. Se houver classificação suspeita, o orçamento sinaliza a revisão antes de apresentar o alerta como conclusivo.

### Comprometido (na tela, em Contas do mês: "Total")

Fonte: `buildPaymentControlOverview`.

É o valor total das obrigações do mês de compromisso:

- despesas manuais pela data de vencimento;
- faturas estruturadas pela competência da fatura;
- cancelamentos excluídos.

### Pago

Soma de:

- despesas manuais marcadas como pagas;
- valores pagos de faturas estruturadas.

### A pagar

```
a_pagar = pendente + atrasado
```

Itens com status legado desconhecido ficam separados e não são tratados automaticamente como dívida pendente.

### Compromissos futuros nos cartões

Soma dos lançamentos vinculados a cada cartão cuja fatura vence depois da fatura selecionada, incluindo parcelas e compras avulsas futuras. O total do resumo de Cartões é a soma dos totais exibidos em cada cartão. Compras sem vínculo salvo ficam fora desse total e aparecem na conciliação.

## Indicador financeiro v2

O antigo rótulo “Saúde financeira” foi substituído por “Indicador financeiro”.

O indicador não é diagnóstico financeiro. Ele resume cinco sinais objetivos do período:

| Fator                       | Peso |
| --------------------------- | ---: |
| Equilíbrio do período       |   30 |
| Reserva no período          |   25 |
| Aderência aos orçamentos    |   20 |
| Pontualidade dos pagamentos |   15 |
| Relação despesas / receitas |   10 |

### Equilíbrio do período

- saldo >= 0: 30 pontos;
- saldo < 0: 0.

### Reserva no período

- > = 20% das receitas: 25;
- > = 10%: 12;
- > 0%: 5;
- 0% ou sem base de receita: 0.

### Aderência aos orçamentos

- há orçamento e todos estão dentro do limite: 20;
- caso contrário: 0.

### Pontualidade

- 0 atrasos: 15;
- 1 atraso: 8;
- 2 ou mais atrasos: 0.

### Relação despesas / receitas

- despesas <= 70% das receitas: 10;
- despesas <= 90%: 5;
- acima de 90% ou sem receita para calcular: 0.

Metas cadastradas e mera existência de receita não geram mais pontos por si só.

### Qualidade dos dados e suspensão da pontuação

Se houver classificação de categoria suspeita no período, o indicador fica **Em revisão** e não exibe uma pontuação numérica até a revisão ser concluída.

Isso evita que um gasto possivelmente classificado na categoria errada altere o orçamento e, por consequência, produza uma pontuação financeira enganosa.

## Revisão de categorias

A aplicação pode sinalizar uma classificação como suspeita quando a descrição apresenta indícios fortes de uma família diferente da categoria atual.

Famílias iniciais:

- combustível;
- transporte por aplicativo;
- consórcio / financiamento;
- empréstimos;
- transferência explícita.

A revisão é não destrutiva:

- nenhuma transação é recategorizada automaticamente;
- a sugestão aparece na lista de Transações;
- o usuário abre a edição e decide se confirma ou não a alteração.

As regras são heurísticas de apoio, não uma fonte de verdade.

O Money também sinaliza a existência de classificações suspeitas antes de destacar aumentos por categoria. Enquanto houver revisão pendente, diagnósticos que dependem da categoria são ocultados.

## Orçamento de performance da Phase 42A

A base anterior operava praticamente no limite técnico: 239,96 KiB de JavaScript inicial para um teto de 240 KiB e 702,85 KiB totais para um teto de 703 KiB.

A Phase 42A também incorporou uma atualização obrigatória do DOMPurify para uma versão fora da faixa vulnerável. Após remover dependências compartilhadas desnecessárias e restaurar o grafo de carregamento inicial, o orçamento foi recalibrado de forma controlada:

- JavaScript inicial gzip: 242 KiB;
- JavaScript total gzip: 707 KiB;
- maior chunk JavaScript: permanece em 140 KiB;
- CSS inicial gzip: permanece em 20 KiB.

A mudança é inferior a 1% e cria uma pequena margem operacional sem liberar gráficos ou bibliotecas de PDF no carregamento inicial.

## Poupança, reservas e metas — Fase 45

### Uma única semântica financeira

Poupança continua sendo um lançamento financeiro separado de receita e despesa por meio de
`isSavings=true`. A Fase 45 adiciona os campos opcionais:

- `savingsMovement`: `deposit` ou `withdrawal`;
- `savingsDestination`: nome da reserva, caixinha, conta ou outro destino;
- `savingsInstitution`: instituição em que o valor está guardado;
- `goalId`: meta financeira vinculada ao movimento.

Lançamentos históricos sem `savingsMovement` são interpretados como depósitos para manter
compatibilidade. Lançamentos históricos sem destino aparecem como **Reserva não classificada**.

### Total reservado x poupado no período

- **Total reservado** = soma histórica de depósitos menos retiradas.
- **Poupado no mês/período** = depósitos menos retiradas dentro do período selecionado.
- Poupança não infla receitas e não é classificada como despesa.
- Retirada de reserva reduz o valor reservado, mas não vira despesa automaticamente.

### Progresso das metas

O campo legado `goal.currentAmount` passa a representar o **saldo inicial / legado** da meta.
Novos aportes feitos pela tela de Metas são gravados como transações de poupança vinculadas por
`goalId`. O progresso efetivo é:

`saldo inicial da meta + depósitos vinculados - retiradas vinculadas`.

Esse modelo preserva metas existentes sem reescrever histórico e evita que novos aportes existam
somente como um número isolado da movimentação financeira.

## Orçamento com vigência

Orçamentos mensais são tratados como **versões com início de vigência**, não como cópias independentes.

- um limite definido em `YYYY-MM` permanece válido nos meses seguintes;
- uma alteração em mês posterior cria uma nova versão e não modifica competências anteriores;
- ao encerrar um limite, é gravada uma versão desativada a partir daquela competência;
- a competência consultada usa sempre a versão mais recente cuja vigência começou naquele mês ou antes;
- registros legados sem `monthKey` passam a ser considerados vigentes a partir do mês corrente na leitura, preservando compatibilidade.

Exemplo: R$ 500 em outubro continua válido em novembro e dezembro. Se janeiro for alterado para
R$ 650, outubro–dezembro permanecem em R$ 500 e janeiro em diante passa a usar R$ 650.
