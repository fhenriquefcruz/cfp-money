const animate = () => !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches

// Quem pede menos movimento vê o gráfico pronto, sem o desenho aos poucos.
export const lineSeries = () => ({
  type: 'monotone',
  dot: false,
  activeDot: { r: 4, strokeWidth: 2 },
  isAnimationActive: animate(),
})

export const barSeries = () => ({ radius: [4, 4, 0, 0], isAnimationActive: animate() })
