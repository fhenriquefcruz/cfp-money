const DAY = 86_400_000
const utc = (iso) => {
  const [year, month, day] = iso.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

export const daysBetweenIso = (from, to) => Math.round((utc(to) - utc(from)) / DAY)
export const addDaysIso = (iso, days) => new Date(utc(iso) + days * DAY).toISOString().slice(0, 10)

export function localTodayIso(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
