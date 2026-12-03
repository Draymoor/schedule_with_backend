import { DateTime } from 'luxon'

export const MOSCOW = 'Europe/Moscow'
export const localDate = (value: string) =>
  DateTime.fromISO(value, { zone: MOSCOW }).setLocale('ru')
export const today = () => DateTime.now().setZone(MOSCOW).toISODate()!
export const shiftDate = (value: string, days: number) =>
  localDate(value).plus({ days }).toISODate()!
export const weekStart = (value: string) =>
  localDate(value).startOf('week').toISODate()!
export const weekDays = (value: string) =>
  Array.from({ length: 7 }, (_, i) => shiftDate(weekStart(value), i))
export const fullDate = (value: string) => {
  const date = localDate(value)
  return `${date.toFormat('ccc').toLocaleUpperCase('ru')}, ${date.toFormat('d MMMM yyyy')}`
}

export function weekLabel (value: string): string {
  const first = localDate(value).startOf('week')
  const last = first.plus({ days: 6 })
  if (first.year !== last.year) {
    return `${first.toFormat('d MMM yyyy')} – ${last.toFormat('d MMM yyyy')}`
  }

  if (first.month !== last.month) {
    return `${first.toFormat('d MMM')} – ${last.toFormat('d MMMM yyyy')}`
  }

  return `${first.day}–${last.toFormat('d MMMM yyyy')}`
}

export function timeMinutes (value: string): number {
  if (value === '24:00') return 1440

  const time = DateTime.fromFormat(value, 'HH:mm', { zone: MOSCOW })
  return time.hour * 60 + time.minute
}

export function withTimeMinutes<T extends { startTime: string, endTime: string }> (item: T) {
  return {
    ...item,
    startMinutes: timeMinutes(item.startTime),
    endMinutes: timeMinutes(item.endTime),
  }
}

export function timeLabel (minutes: number) {
  if (minutes === 1440) return '24:00'

  return DateTime.fromISO('2000-01-01', { zone: MOSCOW })
    .plus({ minutes })
    .toFormat('H:mm')
}
