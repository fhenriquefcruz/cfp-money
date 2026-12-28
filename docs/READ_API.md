# API de leitura (piloto)

**Situação: com dados reais, código pronto e não publicado.** Nenhum workflow publica essa
versão, e a configuração dela não cria endereço público. Só o ambiente de teste é publicável.

Serve para o próprio titular consultar seus dados por fora do app. É a base da futura
integração com o WhatsApp (Julius).

## Limites do piloto

- só leitura: nenhuma consulta cria, altera ou exclui; fora de `/mcp`, só `GET` é aceito;
- uma única conta, definida em `PILOT_UID`;
- uma chave, da qual o servidor guarda apenas o resumo SHA-256;
- observações, anexos, auditoria e e-mail não são devolvidos;
- sem chave válida, nada é lido do banco.

## Consultas

Cabeçalho: `Authorization: Bearer <chave>`. Valores em centavos.

| Endereço                                  | Devolve                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `/v1/summary?month=2026-12`               | Receitas, despesas, poupança e resultado do mês                               |
| `/v1/transactions?month=2026-12&limit=50` | Lançamentos do mês, do mais recente ao mais antigo (até 200); aceita `search` |
| `/v1/categories?month=2026-12`            | Gastos do mês por categoria                                                   |
| `/v1/payments?month=2026-12`              | Contas do mês: pago, a pagar, em atraso e a confirmar                         |
| `/v1/accounts`                            | Contas ativas e saldo registrado                                              |
| `/health`                                 | Se a configuração está completa (não exige chave)                             |

`payment` pode ser `confirmed`, `pending`, `partial`, `cancelled` ou `unknown`. Compras
antigas em fatura aparecem como `unknown`: o pagamento delas fica na fatura.

Os cálculos vêm de `src/domain`, os mesmos das telas. Acima de 5.000 registros por coleção,
a API responde `too-many-records` em vez de devolver um total incompleto.

## Assistentes de IA (MCP)

`POST /mcp` expõe as mesmas consultas no Model Context Protocol, o padrão que assistentes como
Muse e Claude usam para se conectar a outros serviços. Usa a mesma chave. Atende a versão
`2026-07-28` do protocolo, sem sessão, e as anteriores a partir de `2025-03-26`.

| Consulta               | Pergunta que responde                          |
| ---------------------- | ---------------------------------------------- |
| `resumo_do_mes`        | Quanto entrou, saiu e sobrou?                  |
| `contas_a_pagar`       | O que falta pagar? Tem algo atrasado?          |
| `gastos_por_categoria` | Para onde foi o dinheiro?                      |
| `lancamentos`          | Quanto gastei no mercado? Quando paguei a luz? |
| `saldo_das_contas`     | Qual o saldo registrado?                       |

Sem mês informado, vale o mês atual no horário de Brasília. Os valores saem prontos em reais.
Pedidos com cabeçalho `Origin` são recusados: o assistente chama do servidor dele, não de uma
página da web.

**Privacidade:** ao conectar um assistente, o conteúdo de cada resposta (valores, descrições,
categorias) passa para a empresa que o opera e segue a política dela. Conectar é escolha do
titular; trocar a chave corta o acesso na hora.

## Ambiente de teste

`worker/read-api/src/demo.js` responde às mesmas consultas com lançamentos inventados, para
provar a conexão com um assistente antes de expor qualquer dado. Não recebe credencial do
Google. Publica-se pelo workflow **Deploy read API demo**; para retirar, exclua o Worker
`meu-real-read-api-teste` na Cloudflare.

## Para ativar (exige decisão do titular)

1. Criar uma conta de serviço do Google **exclusiva** desta API, com o papel
   `Cloud Datastore Viewer` (somente leitura). Não reutilizar a do Worker de e-mails.
2. Gerar uma chave aleatória de ao menos 32 caracteres e guardar só o SHA-256 em
   `API_KEY_SHA256`.
3. Cadastrar os segredos na Cloudflare e definir o endereço público.

O limite de 60 requisições por minuto, por endereço de origem, já está na configuração.

Para desligar, troque `API_KEY_SHA256` ou remova o Worker. OAuth fica para quando houver
mais de um usuário.
