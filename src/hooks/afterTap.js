let pressing = false

if (typeof window !== 'undefined') {
  const release = () => (pressing = false)
  window.addEventListener('pointerdown', () => (pressing = true), true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
}

// Mostra o aviso só depois que o dedo solta: antes disso, ele empurraria o botão apertado.
export function afterTap(action) {
  const check = () => (pressing ? setTimeout(check, 50) : action())
  setTimeout(check, 150)
}
