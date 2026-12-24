# Arquitetura do Meu Real

Estado em 24/12/2026. A produção roda no **modo Spark**, sem Cloud Functions.

## Camadas ativas em produção

1. **Frontend** React/Vite, publicado como site estático no GitHub Pages e
   instalável como PWA (funciona offline pelo service worker).
2. **Firebase Authentication** (e-mail e Google) e **App Check**.
3. **Cloud Firestore**: dados financeiros em `users/{uid}/...`. Sem backend, as
   regras (`firestore.rules`) são a barreira de segurança.
4. **Worker Cloudflare** (`worker/email-notifications`): lê a fila de avisos a
   cada 15 minutos e envia e-mails a quem é Premium e consentiu.
5. **GitHub Actions**: lint, testes, regras no Emulator, acessibilidade, visual,
   performance, deploy e smoke de produção.

## Código presente, mas inativo

`functions/` (administração, privacidade, integrações e automações) não está
implantado. O frontend usa os caminhos Spark em `src/services/spark*.js`; ver
`docs/SPARK_MODE.md`.

## Organização do frontend

| Camada      | Pasta              | Papel                                         |
| ----------- | ------------------ | --------------------------------------------- |
| Telas       | `src/components`   | Interface; rotas carregadas sob demanda       |
| Estado      | `src/contexts`     | Dados do usuário e ações, por domínio         |
| Repositório | `src/repositories` | Ponto único de acesso aos serviços            |
| Serviços    | `src/services`     | Leitura e gravação no Firestore               |
| Domínio     | `src/domain`       | Regras de negócio puras, com testes unitários |

## Decisões que protegem os dados

- **Pagamentos** passam por `src/services/paymentOperations.js`: cada
  confirmação ou estorno grava uma operação imutável com chave própria, na mesma
  transação. Repetir o envio não duplica, e desfazer restaura o estado anterior.
- **Auditoria de pagamento**: o histórico no lançamento guarda ao menos 12 meses
  (até 400 mudanças); `paymentOperations` não é apagado pelo app.
- **Anexos** ficam em fragmentos no Firestore (até 2 MiB, 6 por transação).
- **Cartões**: compras novas viram parcelas com valor e data próprios; compras
  antigas seguem em faturas, sem migração.
- **Regras do Firestore** têm publicação manual e verificada, separada do deploy
  do site; ver `docs/firestore-rules-publication.md`. O script
  `npm run deploy:firebase` não segue esse processo e não deve ser usado.

## Fronteiras de confiança

- O navegador não recebe segredos; as chaves do Firebase no frontend são públicas.
- O cliente não é confiável: o que precisa ser garantido está nas regras.
- Ações administrativas privilegiadas dependem de `functions/`, hoje inativo.

## Componentes transferíveis

- repositório Git;
- projeto Firebase/Google Cloud;
- Worker e conta Cloudflare;
- domínio e hospedagem;
- secrets e parâmetros;
- documentação e identidade visual.

Mapa completo de coleções: `docs/DATA_MAP.md`.
