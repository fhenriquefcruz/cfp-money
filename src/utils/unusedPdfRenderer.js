// Substitui, no build, as dependências opcionais do jsPDF (html2canvas, canvg e dompurify).
// Só `doc.html()` e `doc.addSvgAsImage()` as usam; o app desenha o PDF diretamente.
throw new Error('Conversão de HTML ou SVG em PDF não está habilitada neste build.')
