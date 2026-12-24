# API de leitura (piloto)

**Situação: código pronto e testado, não publicado.** Nenhum workflow a publica, e a
configuração não cria endereço público.

Serve para o próprio titular consultar seus dados por fora do app. É a base da futura
integração com o WhatsApp (Julius).

## Limites do piloto

- só leitura: qualquer método diferente de `GET` é recusado;
- uma única conta, definida em `PILOT_UID`;
- uma chave, da qual o servidor guarda apenas o resumo SHA-256;
- observações, anexos, auditoria e e-mail não são devolvidos;
- sem chave válida, nada é lido do banco.

## Consultas

Cabeçalho: `Authorization: Bearer <chave>`. Valores em centavos.

| Endereço                                  | Devolve                                                      |
| ----------------------------------------- | ------------------------------------------------------------ |
| `/v1/summary?month=2026-12`               | Receitas, despesas, poupança e resultado do mês              |
| `/v1/transactions?month=2026-12&limit=50` | Lançamentos do mês, do mais recente ao mais antigo (até 200) |
| `/v1/accounts`                            | Contas ativas e saldo registrado                             |
| `/health`                                 | Se a configuração está completa (não exige chave)            |

`payment` pode ser `confirmed`, `pending`, `partial`, `cancelled` ou `unknown`. Compras
antigas em fatura aparecem como `unknown`: o pagamento delas fica na fatura.

Os cálculos vêm de `src/domain`, os mesmos das telas. Acima de 5.000 registros por coleção,
a API responde `too-many-records` em vez de devolver um total incompleto.

## Para ativar (exige decisão do titular)

1. Criar uma conta de serviço do Google **exclusiva** desta API, com o papel
   `Cloud Datastore Viewer` (somente leitura). Não reutilizar a do Worker de e-mails.
2. Gerar uma chave aleatória de ao menos 32 caracteres e guardar só o SHA-256 em
   `API_KEY_SHA256`.
3. Cadastrar os segredos na Cloudflare e definir o endereço público.
4. Configurar um limite de requisições na Cloudflare antes de divulgar o endereço.

Para desligar, troque `API_KEY_SHA256` ou remova o Worker. OAuth fica para quando houver
mais de um usuário.
