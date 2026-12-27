---
name: design-meu-real
description: Regras de design, texto e acessibilidade do Meu Real. Use ao criar ou alterar qualquer tela, componente, cor, texto de interface ou imagem de referência visual.
---

# Design do Meu Real

Quem usa está no celular, com pressa e sem formação em finanças. Toda tela responde primeiro uma
pergunta; o resto vem depois ou sai.

## Antes de desenhar

Escreva em uma frase a pergunta que a tela responde e a ação principal. Se houver duas perguntas,
são duas telas ou uma delas é secundária. Início responde: quanto está livre, o que falta pagar e
para onde foi o dinheiro.

## Regras

- **Alinhamento:** cartões da mesma coluna têm a mesma largura; blocos da mesma linha têm a mesma
  altura; nenhum bloco ocupa meia linha sozinho. Meça com `getBoundingClientRect`, não a olho.
- **Cor tem função:** azul é ação e sobra; vermelho é atraso ou falta. Nada decorativo usa as duas.
  Cor nova entra em `src/styles/tokens.css`, nunca fixa no componente.
- **Vidro com função:** o visual segue o Liquid Glass: luz de fundo azul e laranja, cartões translúcidos
  com reflexo na borda. Desfoque só nos comandos que flutuam (barra, menu); cartão usa
  `aurora-card`, sem desfoque, para não pesar no celular. Campo, janela e formulário são sólidos.
  Tudo sai de `src/styles/glass.css` e `tokens.css`. Texto sobre vidro usa `--*-text`, nunca `--*-icon`.
- **Uma ideia por bloco:** prefira lista a cartão dentro de cartão. Texto de ajuda só onde há dúvida real.
- **Não mostre aviso vazio:** com zero itens, o aviso não aparece.
- **Celular primeiro:** funcione em 320 px sem rolagem lateral; toque de 44 px; campo com letra de
  16 px; ação principal ao alcance do polegar.
- **Acessibilidade (WCAG 2.2 AA):** texto 4,5:1, contornos 3:1, foco visível, nome em todo botão
  de ícone, estado anunciado, nada só por cor, movimento reduzido respeitado. Vale nos dois temas.
- **Nada digitado some:** mudar uma opção não apaga outro campo sem avisar.

## Texto

Palavras de quem usa ("Quando você vai pagar?", não "Vencimento da competência"). Voz ativa, frase
curta. O botão e o aviso usam o mesmo verbo. Erro diz o que fazer. Se o lançamento foi parar em
outro mês, o aviso diz qual.

## Verificação

1. Capture em 320, 390, 820 e 1440 px, claro e escuro, e **olhe** as imagens.
2. Teste com lista vazia, nome longo e valor de seis dígitos.
3. Rode `npm run test:a11y` (inclui o contraste medido nos pixels, `contrast.spec.js`) e `npm run test:visual`.
4. Mudou de propósito? Atualize só as referências afetadas e declare cada uma no pull request.
   As referências são geradas no Linux do CI; fontes de outra máquina dão diferenças falsas.
5. Chame o agente `designer` e trate os apontamentos antes de publicar.
