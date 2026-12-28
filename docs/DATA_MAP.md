# Mapa de dados

## Documento principal

`users/{uid}`

Contém cadastro, campos antigos de plano e de um assistente retirado (guardados, sem uso), versões jurídicas aceitas e metadados da conta.

## Subcoleções do usuário

- `transactions`;
- `creditCards`;
- `invoiceEvents`;
- `goals`;
- `budgets`;
- `accounts` (Fase 1.1);
- `investments` (Fase 1);
- demais subcoleções criadas pelo produto.

### Contas — Fase 1.1

`users/{uid}/accounts/{accountId}`: identidade pelo ID do documento; `name`,
`type` (`bank`, `broker`, `wallet`, `cash`, `other`), `institution`, `color`,
`icon`, `initialBalanceCents` (inteiro assinado, entre -999999999999 e
999999999999), `archived`, `createdAt` e `updatedAt` (timestamps do servidor).
Nome obrigatório até 80 caracteres; instituição obrigatória para banco e
corretora, opcional nos demais tipos, até 120 caracteres. Cor hexadecimal
RGB e ícone de lista fechada. A conta arquivada permanece consultável pelo
próprio titular e não é editada, excluída ou reativada pelo cliente nesta etapa.

O saldo inicial é declarado pelo usuário; nenhum movimento existente é lido,
vinculado ou alterado por este módulo. Saldo por conta com movimentos e
referência temporal pertence à etapa 1.2. Não há consulta bancária em tempo real.
A exportação Spark inclui contas ativas e arquivadas. O fluxo Spark de exclusão
é um pedido de atendimento manual; a remoção final das subcoleções deve incluir
`accounts`, a ser verificada operacionalmente antes de produção. Nenhuma rotina
privilegiada ou migração de dados é ativada nesta etapa.

### Investimentos — Fase 1

`users/{uid}/investments/{investmentId}`: `schemaVersion` (1), `name`, `kind`
(lista em `src/domain/investments.js`), `institution`, `investedCents` e
`currentCents` (inteiros, em centavos), `valuedAt` e `maturityDate` (datas
`AAAA-MM-DD`; vencimento opcional, `null`), `revision`, `createdAt` e `updatedAt`.

Os valores são declarados pelo usuário, sem consulta a instituições. Aportes e
resgates atualizam o próprio documento e não criam transações. `revision` impede
que dois aparelhos, ou a repetição de um envio, apliquem o mesmo movimento duas
vezes. O isolamento por titular vem da regra geral de `users/{uid}`; o formato é
validado só pelo cliente até uma regra específica ser publicada. A exportação
Spark inclui a coleção; a exclusão de conta também deve removê-la.

## Coleções globais

- `categories`: categorias padrão e categorias próprias identificadas por `ownerUid`;
- `adminAudit`: ações administrativas;
- `integrationLinkCodes`: códigos temporários em HMAC;
- `userIntegrations`: vínculo por UID;
- `privacyConsents`: histórico de aceites;
- `accountDeletionRequests`: solicitações em prazo de segurança;
- `privacyAudit`: confirmação pseudonimizada de exclusões concluídas.

## Exclusão

A rotina remove dados do usuário, categorias próprias, integrações, rascunhos, consentimentos identificáveis e a identidade no Firebase Authentication. O registro final utiliza hash do UID.

## Poupança e reservas — Fase 45

Poupança continua armazenada em `users/{uid}/transactions`; não existe uma coleção paralela de
saldo. Transações com `isSavings=true` podem incluir:

- `savingsMovement`: depósito ou retirada;
- `savingsDestination`: destino/caixinha/reserva;
- `savingsInstitution`: instituição opcional;
- `goalId`: meta opcional associada.

O saldo reservado é derivado do histórico de movimentos. Registros anteriores à Fase 45, sem
esses campos, continuam válidos como depósitos em **Reserva não classificada**.

Como os novos atributos pertencem à coleção `transactions`, os fluxos existentes de exportação,
exclusão e backup continuam cobrindo esses dados sem criar uma nova superfície de persistência.

### Etapa 1.2 — vínculo opcional de transação

`users/{uid}/transactions/{id}.accountId`: ID de conta ativa do mesmo UID ao vincular; ausência ou string vazia significa sem vínculo. Arquivamento preserva vínculos existentes. Nenhuma migração. Exportação CSV/PDF inclui ID; importação não restaura vínculos automaticamente. A exportação de privacidade preserva os documentos.

Saldo registrado = saldo inicial em centavos + receitas/retiradas confirmadas − despesas/aportes confirmados. Não é saldo bancário. Sem vínculo, crédito, transferências, cancelamentos e liquidações de fatura não entram. Estado ausente/desconhecido não é pendência nem confirmação; fica fora do cálculo e é sinalizado. Estados parciais não entram integralmente. Confirmação individual utiliza `paymentStatus`, `isPaid`, `paidAt`; desfazer marca pendente. Séries novas não recebem confirmação em massa. Conferir duplicidade com saldo inicial antes de vincular histórico. Indicadores existentes de competência não mudam.

### Etapa 1.3 — operações de pagamento

- `users/{uid}/paymentOperations/{operationId}`: registro imutável de cada confirmação, retorno a pendente, desfazer, pagamento ou estorno de fatura, com o estado anterior e o posterior. O ID identifica a intenção: repetir a mesma ação não gera outro registro.
- Desde o MR003-C, as regras exigem essa operação para mudar a situação de qualquer transação e para registrar ou estornar pagamento de fatura. Dados anteriores não são migrados: entram no protocolo na próxima mudança. Eventos de fatura não podem ser editados, e a data de pagamento não pode ser futura.
- `users/{uid}/paymentReversalClaims/{paymentId}`: garante um único estorno por pagamento protegido.
- `transactions` recebe `settlementRevision` e `lastSettlementOperationId` na primeira operação. Registros antigos não são migrados.

Ações em massa são atômicas e limitadas a cinco lançamentos. As duas coleções entram na exportação de privacidade e devem ser incluídas na remoção final da conta. Lançamentos criados já pagos, inclusive por CSV, ainda não geram operação.

### Etapa 1.4 — cartões

- `users/{uid}/transactions/{transactionId}` com `cardMode: 'direct'`: compra no cartão registrada a partir da etapa 1.4. Cada parcela é uma despesa com valor e data de pagamento próprios, paga individualmente e fora das faturas. Compras sem esse campo continuam agrupadas por fatura; não há migração.
- `users/{uid}/transactions/muse-{32 hex}` com `origin: 'muse'`: criada pelo assistente, pela API. As regras só aceitam a criação; depois disso é uma transação comum, editada e excluída no app.
