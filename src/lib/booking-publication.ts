import { slotsOverlap } from './booking-form.ts'

import type { BookingEditInput, ScheduleEvent } from '../types/schedule.ts'

interface PublicationConflicts {
  replacesEventId?: string
  eventConflicts: Pick<ScheduleEvent, 'id' | 'title'>[]
}

interface PublicationCandidate extends PublicationConflicts {
  id: string
  hasStaleMove: boolean
}

export function publishableBookingIds (bookings: PublicationCandidate[]) {
  let candidates = bookings.filter(booking => !booking.hasStaleMove)
  while (candidates.length) {
    const replacedIds = new Set(candidates.map(booking => booking.replacesEventId))
    const remaining = candidates.filter(booking => booking.eventConflicts.every(event => replacedIds.has(event.id)))
    if (remaining.length === candidates.length) break

    // У исключённых правок исходные интервалы остаются занятыми.
    candidates = remaining
  }
  return new Set(candidates.map(booking => booking.id))
}

export function publicationProblem (bookings: (BookingEditInput & PublicationConflicts)[]) {
  const changes = new Map<string, string>()
  for (const { title, replacesEventId } of bookings) {
    if (!replacesEventId) continue

    const previous = changes.get(replacesEventId)
    if (previous !== undefined) {
      return `«${previous}» и «${title}» изменяют одно мероприятие. Снимите одну из заявок с публикации.`
    }
    changes.set(replacesEventId, title)
  }

  for (const [index, first] of bookings.entries()) {
    const event = first.eventConflicts.find(event => !changes.has(event.id))
    if (event) return `Заявка «${first.title}» пересекается с мероприятием «${event.title}».`

    const second = bookings.slice(index + 1).find(other => slotsOverlap(first, other))
    if (second) {
      return `«${first.title}» и «${second.title}» пересекаются в одной аудитории. Снимите одну из заявок с публикации.`
    }
  }
  return ''
}
