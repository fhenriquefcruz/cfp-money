---
name: engenharia-meu-real
description: Como alterar, limpar, testar e publicar o Meu Real sem quebrar dados nem repetir erros antigos. Use ao mexer em lógica, dados, regras do Firestore, dependências, CI, remoção de código ou deploy.
---

# Engenharia do Meu Real

## Fluxo

1. **Repita o problema** no modo E2E ou num teste antes de corrigir. Sem repetição não há correção.
2. Ache a causa na camada certa: regra de negócio em `src/domain` (pura e testada), dados em
   `src/services`, estado em `src/contexts`, tela em `src/components`.
3. Escreva o teste que falha, corrija, veja passar.
4. Procure o mesmo padrão nos outros lugares.
5. Rode `npm run validate:all` e os testes de navegador ligados à mudança; chame o `testador`.
6. Um assunto por pull request; um passo por vez em produção; confira o site depois.

## Regras de dados

- Dinheiro em centavos inteiros ao somar ou dividir; as parcelas somam exatamente o total.
- O mês de um lançamento vem de `getTransactionLedgerDate`. Não crie outra conta de mês.
- Registros antigos têm campos faltando. Leia com tolerância; não migre sem decisão do dono.
- Status de pagamento muda só por `paymentOperations`, nunca junto com outros campos.
- Regra do Firestore: teste no Emulator, publique por workflow manual, promova a referência em
  pull request próprio.

## Limpeza segura

Antes de apagar: busque o nome no projeto inteiro (código, testes, scripts, workflows, docs),
verifique nome montado dinamicamente e entenda se outra peça o substituiu. Rode tudo depois.
`functions/` está inativo por decisão e fica. Limpeza não se mistura com mudança de comportamento.

## Trava de qualidade

`npm run check:quality` compara com `scripts/quality-ratchet.json` e falha se algum número piorar.
Melhorou: rode com `-- --update`. Só aumente um limite à mão, com o motivo no pull request.

## Erros que já aconteceram

- Tela passa aqui e falha no CI por diferença de fonte: dê folga ao texto, não largura exata.
- Parâmetro removido "sem uso" que valia para telas a partir de 360 px: teste cada largura.
- Resultado declarado sem ter rodado: só relate o que a saída mostrou.
- Compra salva em outro mês sem aviso parece perdida: diga sempre onde o lançamento ficou.
- `npm run deploy:firebase` contorna a publicação verificada das regras: não use.
