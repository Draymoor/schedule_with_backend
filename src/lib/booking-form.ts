import { z } from 'zod'

import { timeMinutes } from './calendar.ts'

import type { BookingEditInput, BookingSlot } from '../types/schedule.ts'

const clockTime = z.iso.time({ precision: -1, error: 'Введите время от 00:00 до 23:59' })

export function slotFields ({ date, roomId, startTime, endTime }: BookingSlot) {
  return { date, roomId, startTime, endTime }
}

export function sameSlot (left: BookingSlot, right: BookingSlot) {
  return left.date === right.date && left.roomId === right.roomId &&
    left.startTime === right.startTime && left.endTime === right.endTime
}

export function matchesOriginal (current: BookingEditInput | undefined, original: BookingEditInput) {
  return !!current && current.title === original.title && sameSlot(current, original)
}

export function slotsOverlap (left: BookingSlot, right: BookingSlot) {
  return left.date === right.date && left.roomId === right.roomId &&
    left.startTime < right.endTime && right.startTime < left.endTime
}

export function intervalDuration (startTime: string, endTime: string) {
  const minutes = timeMinutes(endTime) - timeMinutes(startTime)
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return [hours && `${hours} ч`, remainder && `${remainder} мин`].filter(Boolean).join(' ')
}

const bookingFields = z.object({
  title: z.string().trim().min(1, 'Укажите название мероприятия'),
  roomId: z.string().min(1, 'Выберите аудиторию'),
  date: z.iso.date('Укажите дату мероприятия'),
  startTime: clockTime,
  endTime: z.union([clockTime, z.literal('24:00')], { error: 'Введите время от 00:00 до 24:00' }),
})

function validateInterval ({ startTime, endTime }: BookingSlot, context: z.RefinementCtx) {
  const invalidTime = context.issues.some(issue => issue.path?.[0] === 'startTime' || issue.path?.[0] === 'endTime')
  if (invalidTime) return

  const minutes = timeMinutes(endTime) - timeMinutes(startTime)
  if (minutes <= 0) {
    context.addIssue({ code: 'custom', message: 'Окончание должно быть позже начала' })
  } else if (minutes < 15) {
    context.addIssue({ code: 'custom', message: 'Минимальная длительность — 15 минут' })
  }
}

export const bookingEditSchema = bookingFields.superRefine(validateInterval)
export const bookingSlotSchema = bookingFields.omit({ title: true }).superRefine(validateInterval)
