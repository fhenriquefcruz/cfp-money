# Meu Real

App web de finanças pessoais em pt-BR (React, Vite, Firebase Spark, GitHub Pages), usado
principalmente no celular. Produção: https://app.meurealapp.com.br/

## Antes de mexer

- Tela, texto ou cor: siga a skill `design-meu-real`.
- Lógica, dados, regras, limpeza ou publicação: siga a skill `engenharia-meu-real`.
- Antes do pull request, use os agentes `testador` (sempre) e `designer` (se a tela mudou).
- Arquitetura: `docs/ARCHITECTURE.md`. Significado dos valores: `docs/FINANCIAL_SEMANTICS.md`.
  `docs/historico/` é passado, não orientação.

## Decisões vigentes

Não mude por conta própria; se discordar, argumente em separado.

- Plano Spark, sem Cloud Functions em produção. O código em `functions/` permanece.
- Compra no cartão conta no mês em que a pessoa **paga**. O cadastro do cartão é opcional.
  Compras antigas, em fatura, continuam como estão. Sem Open Finance e sem ciclo de fatura novo.
- Data de pagamento realizado pode ser passada, nunca futura.
- Anexos em fragmentos no Firestore: 2 MiB cada, 6 por transação.
- Vínculo a contas é opcional. Auditoria de pagamento guarda 12 meses.
- Investimentos: rentabilidade simples e avisos só no app.

## Nunca

- Usar dados ou conta reais em teste. Use o modo E2E ou o Emulator.
- Pôr dados de usuários, segredos ou chaves no repositório, que é público, ou nos logs.
- Publicar regras do Firestore fora do processo de `docs/firestore-rules-publication.md`.
- Dizer que algo está pronto sem ter rodado a verificação. Separe verificado, estimado e não verificado.

## Comandos

- `npm run validate:all`: lint, testes, build, trava de qualidade e orçamento de performance.
- `npm run test:e2e`, `npm run test:a11y`, `npm run test:visual`: navegador.
- `npm run check:quality`: números que só podem diminuir.
