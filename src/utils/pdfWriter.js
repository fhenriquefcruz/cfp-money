// Gerador mínimo de PDF: texto, retângulos, linhas e páginas A4, sem dependências.
// Roda no navegador e no servidor da API, cujo plano grátis dá só 10 ms de processamento.
export const PAGE = { width: 595.28, height: 841.89 }

// Larguras de Helvetica e Helvetica-Bold (WinAnsi, caracteres 32 a 255), em milésimos.
// prettier-ignore
const WIDTHS = {
  regular: '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500'.split(' ').map(Number),
  bold: '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556'.split(' ').map(Number),
}

// Caracteres comuns em português que o WinAnsi guarda fora da posição do Unicode.
const SPECIAL = new Map(
  Object.entries({
    '€': 128,
    '‚': 130,
    '„': 132,
    '…': 133,
    '‘': 145,
    '’': 146,
    '“': 147,
    '”': 148,
    '•': 149,
    '–': 150,
    '—': 151,
    '™': 153,
    '−': 45,
  }),
)

// Emojis e outros símbolos sem desenho nesta fonte são omitidos.
export function toWinAnsi(value) {
  let text = ''
  for (const character of String(value ?? '').normalize('NFC')) {
    const code = SPECIAL.get(character) ?? character.codePointAt(0)
    if (code >= 32 && code <= 255 && !(code >= 127 && code <= 159 && !SPECIAL.has(character))) {
      text += String.fromCharCode(code)
    } else if (/\s/.test(character)) text += ' '
  }
  return text.replace(/ {2,}/g, ' ').trim()
}

const number = (value) => String(Math.round(value * 100) / 100)
const escape = (text) => text.replace(/[\\()]/g, '\\$&')
// Aceita #abc e #aabbcc; cor inválida vira cinza, porque um NaN apagaria o resto da página.
function channels(color) {
  let hex = /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(color) ? color.slice(1) : '94a3b8'
  if (hex.length === 3) hex = hex.replace(/./g, '$&$&')
  return [0, 2, 4].map((start) => number(parseInt(hex.slice(start, start + 2), 16) / 255)).join(' ')
}

export function textWidth(text, size, bold = false) {
  const widths = WIDTHS[bold ? 'bold' : 'regular']
  let total = 0
  for (let index = 0; index < text.length; index += 1) total += widths[text.charCodeAt(index) - 32]
  return (total * size) / 1000
}

const cut = (text, width, size, bold) => {
  let end = text.length
  while (end > 0 && textWidth(`${text.slice(0, end)}\x85`, size, bold) > width) end -= 1
  return `${text.slice(0, end).trimEnd()}\x85`
}

// Quebra em até `lines` linhas; o que não couber termina em reticências.
export function wrapText(value, width, size, { bold = false, lines = 1 } = {}) {
  const result = []
  let current = ''
  const words = toWinAnsi(value).split(' ')
  for (let index = 0; index < words.length; index += 1) {
    const next = current ? `${current} ${words[index]}` : words[index]
    if (textWidth(next, size, bold) <= width) {
      current = next
    } else if (result.length === lines - 1 || !current) {
      return [
        ...result,
        cut([current, ...words.slice(index)].filter(Boolean).join(' '), width, size, bold),
      ]
    } else {
      result.push(current)
      current = words[index]
      if (textWidth(current, size, bold) > width) {
        return [...result, cut(words.slice(index).join(' '), width, size, bold)]
      }
    }
  }
  return [...result, current]
}

// As medidas partem do canto superior esquerdo, como na tela.
export function createPdf({ title }) {
  const pages = []
  let page
  const up = (y) => PAGE.height - y

  const roundedPath = (x, y, width, height, radius) => {
    const r = Math.min(radius, width / 2, height / 2)
    const k = r * 0.4477
    const [left, right, top, bottom] = [x, x + width, up(y), up(y + height)]
    const point = (...values) => values.map(number).join(' ')
    return [
      `${point(left + r, top)} m ${point(right - r, top)} l`,
      `${point(right - k, top, right, top - k, right, top - r)} c ${point(right, bottom + r)} l`,
      `${point(right, bottom + k, right - k, bottom, right - r, bottom)} c ${point(left + r, bottom)} l`,
      `${point(left + k, bottom, left, bottom + k, left, bottom + r)} c ${point(left, top - r)} l`,
      `${point(left, top - k, left + k, top, left + r, top)} c h`,
    ].join(' ')
  }

  const pdf = {
    addPage() {
      page = []
      pages.push(page)
    },
    pageCount: () => pages.length,
    setPage(index) {
      page = pages[index]
    },
    box(x, y, width, height, { radius = 0, fill, stroke, gradient = false }) {
      if (width <= 0 || height <= 0) return
      const path = roundedPath(x, y, width, height, radius)
      if (fill) page.push(`${channels(fill)} rg ${path} f`)
      if (gradient) page.push(`q ${path} W n /Brand sh Q`)
      if (stroke) page.push(`${channels(stroke)} RG 0.75 w ${path} S`)
    },
    path(points, { color, width }) {
      const [first, ...rest] = points.map(([x, y]) => `${number(x)} ${number(up(y))}`)
      page.push(
        `${channels(color)} RG ${width} w 1 J 1 j ${first} m ${rest.map((item) => `${item} l`).join(' ')} S 0 J 0 j`,
      )
    },
    // `encoded` já passou por toWinAnsi ou wrapText.
    encoded(text, x, y, { size, color, bold = false, align = 'left' }) {
      const width = align === 'left' ? 0 : textWidth(text, size, bold)
      const left = x - (align === 'right' ? width : width / 2)
      page.push(
        `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${channels(color)} rg ${number(left)} ${number(up(y))} Td (${escape(text)}) Tj ET`,
      )
    },
    text(value, x, y, options) {
      pdf.encoded(toWinAnsi(value), x, y, options)
    },

    // Bytes do arquivo. `gradient` são as duas cores do degradê do cabeçalho.
    build(gradient) {
      const objects = [
        '<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>',
        `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${7 + index * 2} 0 R`).join(' ')}] >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
        `<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [0 0 ${PAGE.width} 0] /Extend [true true] /Function << /FunctionType 2 /Domain [0 1] /N 1 /C0 [${channels(gradient[0])}] /C1 [${channels(gradient[1])}] >> >>`,
        `<< /Title (${escape(toWinAnsi(title))}) /Creator (Meu Real) >>`,
      ]
      pages.forEach((commands, index) => {
        const content = commands.join('\n')
        objects.push(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Contents ${8 + index * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /Shading << /Brand 5 0 R >> >> >>`,
          `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
        )
      })

      let file = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'
      const offsets = objects.map((object, index) => {
        const offset = file.length
        file += `${index + 1} 0 obj\n${object}\nendobj\n`
        return `${String(offset).padStart(10, '0')} 00000 n \n`
      })
      const start = file.length
      file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${start}\n%%EOF\n`

      const bytes = new Uint8Array(file.length)
      for (let index = 0; index < file.length; index += 1) bytes[index] = file.charCodeAt(index)
      return bytes
    },
  }
  return pdf
}
