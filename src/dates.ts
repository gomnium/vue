import type { DateFormat } from './types.js'

// Calendar dates never cross time zones. Instants use the viewer's time zone.
export function dateFormatter(language: string | undefined, format: DateFormat = 'locale') {
  const date = new Intl.DateTimeFormat(language, {dateStyle:'medium',timeZone:'UTC'})
  const instant = new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'})
  const time = new Intl.DateTimeFormat(language,{timeStyle:'short'})
  const pad = (n: number) => String(n).padStart(2,'0')
  return (value: unknown, type: 'date' | 'datetime') => {
    if (value == null || value === '') return '—'
    const raw = String(value)
    const calendar = type === 'date'
    const day = calendar && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw + 'T00:00:00Z') : new Date(raw)
    if (!Number.isFinite(day.getTime())) return raw
    if (format === 'locale') return calendar ? date.format(day) : instant.format(day)
    const yyyy = String(calendar ? day.getUTCFullYear() : day.getFullYear()).padStart(4,'0')
    const mm = pad(1 + (calendar ? day.getUTCMonth() : day.getMonth()))
    const dd = pad(calendar ? day.getUTCDate() : day.getDate())
    const formatted = format.replace('yyyy',yyyy).replace('MM',mm).replace('dd',dd)
    return calendar ? formatted : formatted + ' ' + time.format(day)
  }
}
