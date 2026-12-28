import { format, isSameDay, isSameYear, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'

// Rótulos do grupo de um dia na lista. O ano só aparece quando não é o atual.
export const dateGroupMeta = (dateStr, today = new Date()) => {
  const date = new Date(dateStr + 'T00:00:00')

  const relative = isSameDay(date, today)
    ? 'Hoje'
    : isSameDay(date, subDays(today, 1))
      ? 'Ontem'
      : format(date, isSameYear(date, today) ? 'EEEE' : 'EEEE, yyyy', { locale: ptBR })

  return {
    relative: relative.charAt(0).toUpperCase() + relative.slice(1),
    day: format(date, 'dd'),
    month: format(date, 'MMM', { locale: ptBR }).replace('.', ''),
  }
}
