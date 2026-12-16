# Mapa de dados

## Documento principal

`users/{uid}`

Contém cadastro, plano, preferências do Money, versões jurídicas aceitas e metadados da conta.

## Subcoleções do usuário

- `transactions`;
- `creditCards`;
- `invoiceEvents`;
- `goals`;
- `budgets`;
- `accounts` (Fase 1.1);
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
