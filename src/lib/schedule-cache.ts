import { get, setMany, update } from 'idb-keyval'
import { z } from 'zod'

import { weekDays } from './calendar.ts'

import type { ScheduleEvent, ScheduleResponse } from '../types/schedule.ts'

const cachedScheduleSchema = z.object({
  date: z.string(),
  savedAt: z.number().nonnegative(),
  rooms: z.array(z.object({ id: z.string(), name: z.string() })),
  events: z.array(z.object({
    id: z.string(),
    date: z.string(),
    roomId: z.string(),
    title: z.string(),
    startTime: z.string(),
    endTime: z.string(),
    ownerId: z.string().nullable().default(null),
    responsible: z.string(),
  })),
})

const cacheKey = (date: string) => `schedule:v1:${date}`

function parseCachedDay (cached: unknown, date: string) {
  const result = cachedScheduleSchema.safeParse(cached)
  if (!result.success || result.data.date !== date) return null
  if (result.data.events.some(event => event.date !== date)) return null
  return result.data
}

export async function readCachedSchedule (date: string) {
  try {
    const cached = await get(cacheKey(date))
    return parseCachedDay(cached, date)
  } catch {
    return null
  }
}

export async function updateCachedEvents (date: string, updateEvents: (events: ScheduleEvent[]) => ScheduleEvent[]) {
  try {
    await update(cacheKey(date), cached => {
      const day = parseCachedDay(cached, date)
      return day ? { ...day, events: updateEvents(day.events) } : cached
    })
  } catch {
    // При недоступном IndexedDB расписание остаётся в кеше запросов.
  }
}

export async function saveCachedWeek (weekStart: string, schedule: ScheduleResponse) {
  const savedAt = Date.now()
  const days = weekDays(weekStart).map(date => ({
    date,
    savedAt,
    rooms: schedule.rooms,
    events: schedule.events.filter(event => event.date === date),
  }))

  try {
    await setMany(days.map(day => [cacheKey(day.date), day]))
    return savedAt
  } catch {
    // The network response remains usable when browser storage is unavailable.
    return null
  }
}
