import { get, set } from 'idb-keyval'
import { z } from 'zod'

import type { ScheduleResponse } from '../types/schedule.ts'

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
    responsible: z.string(),
  })),
})

const cacheKey = (date: string) => `schedule:v1:${date}`

export async function readCachedSchedule (date: string) {
  try {
    const cached = await get(cacheKey(date))

    const result = cachedScheduleSchema.safeParse(cached)
    if (!result.success || result.data.date !== date) return null
    if (result.data.events.some(event => event.date !== date)) return null
    return result.data
  } catch {
    return null
  }
}

export async function saveCachedSchedule (date: string, schedule: ScheduleResponse) {
  const savedAt = Date.now()
  try {
    await set(cacheKey(date), {
      date,
      savedAt,
      rooms: schedule.rooms,
      events: schedule.events,
    })
    return savedAt
  } catch {
    // The network response remains usable when browser storage is unavailable.
    return null
  }
}
