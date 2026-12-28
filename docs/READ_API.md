# API de leitura (piloto)

**Situação:** o ambiente de teste está no ar e já foi consultado pelo Muse (28/12/2026). A versão
com dados reais está pronta e **não publicada**: depende da decisão do titular e dos segredos dele.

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

### Relatório em PDF

`/v1/report.pdf?month=2026-12` devolve o arquivo que o botão **PDF** do app gera para o mesmo mês,
com o mesmo código (`src/domain/statementPdf.js`). Opções:

| Opção    | Efeito                                     |
| -------- | ------------------------------------------ |
| `until`  | Último mês do período; no máximo 12 meses  |
| `type`   | `income`, `expense` ou `savings`           |
| `search` | Só os lançamentos que combinam com a busca |
| `title`  | Título do relatório, até 80 caracteres     |

Com `type` ou `search`, o quadro "Contas do período" não aparece, porque ele considera o mês
inteiro. O relatório não traz observações, anexos nem auditoria.

`payment` pode ser `confirmed`, `pending`, `partial`, `cancelled` ou `unknown`. Compras
antigas em fatura aparecem como `unknown`: o pagamento delas fica na fatura.

Os cálculos vêm de `src/domain`, os mesmos das telas. Acima de 5.000 registros por coleção,
a API responde `too-many-records` em vez de devolver um total incompleto.

### Erro 403

A API não devolve 403 em `/v1/*`; chave errada recebe 401. Um 403 vem da proteção do
[`workers.dev`](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/), que
barra o `User-Agent` padrão de bibliotecas, como `Python-urllib`, antes de a chamada chegar aqui.
O cliente precisa se identificar, por exemplo com `User-Agent: MeuRealConnector/1.0`.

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

1. No Google Cloud, projeto `cfp-money`, criar uma conta de serviço **exclusiva** desta API, só com
   o papel `Cloud Datastore Viewer` (`roles/datastore.viewer`), e baixar a chave em JSON. Não
   reutilizar a do Worker de e-mails; a publicação recusa.
2. No GitHub, em **Settings > Secrets and variables > Actions**, cadastrar:
   - `READ_API_GOOGLE_CREDENTIALS`: o conteúdo inteiro do arquivo JSON;
   - `READ_API_PILOT_UID`: o UID da própria conta (Firebase > Authentication);
   - `READ_API_KEY`: uma senha aleatória de 32 a 200 letras, números, `-` ou `_`. A Cloudflare
     recebe só o SHA-256 dela.
3. Rodar o workflow **Deploy read API** e escrever `PUBLICAR`.
4. Informar a mesma chave na página segura do assistente e apagar o arquivo JSON do computador.

O papel `Cloud Datastore Viewer` lê o banco inteiro do projeto; é o código da API que restringe a
consulta a `PILOT_UID`. Por isso a credencial nunca sai do GitHub e da Cloudflare.

O limite de 60 requisições por minuto, por endereço de origem, já está na configuração.

Para cortar o acesso, troque `READ_API_KEY` e publique de novo, ou exclua o Worker
`meu-real-read-api` na Cloudflare. OAuth fica para quando houver
mais de um usuário.
