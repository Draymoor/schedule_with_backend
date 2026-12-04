import { shallowReactive } from 'vue'
import { defineStore } from 'pinia'
import { z } from 'zod'

import { bookingEditSchema, bookingSlotSchema } from '../lib/booking-form.ts'

import type { BookingPlacementInput, BookingSlot, OrganizerBooking } from '../types/schedule.ts'

type Moves = Record<string, BookingPlacementInput>

const moveSchema = z.object({ original: bookingEditSchema, placement: bookingSlotSchema })
  .refine(({ original, placement }) => original.date === placement.date)
const movesSchema = z.record(z.string(), moveSchema)
const slotFields = bookingSlotSchema.keyof().options

function storageKey (userId: string) {
  return `organizer-moves:review:${encodeURIComponent(userId)}`
}

function readMoves (userId: string): Moves {
  try {
    const raw = sessionStorage.getItem(storageKey(userId))
    if (raw) {
      const result = movesSchema.safeParse(JSON.parse(raw))
      if (result.success) return result.data
    }
  } catch {
    // При недоступном хранилище расстановка работает в памяти вкладки.
  }
  return {}
}

export const useOrganizerMovesStore = defineStore('organizer-moves', () => {
  const byUser = shallowReactive(new Map<string, Moves>())

  function list (userId: string) {
    let moves = byUser.get(userId)
    if (!moves) {
      moves = readMoves(userId)
      byUser.set(userId, moves)
    }
    return moves
  }

  function save (userId: string, moves: Moves) {
    byUser.set(userId, moves)
    const key = storageKey(userId)
    try {
      if (Object.keys(moves).length) {
        sessionStorage.setItem(key, JSON.stringify(moves))
      } else {
        sessionStorage.removeItem(key)
      }
    } catch {
      // Текущая расстановка доступна в памяти вкладки.
    }
  }

  function remove (userId: string, ids: string[]) {
    const moves = { ...list(userId) }
    for (const id of ids) delete moves[id]
    save(userId, moves)
  }

  function stage (userId: string, booking: OrganizerBooking, placement: BookingSlot) {
    const { id, title, roomId, date, startTime, endTime } = booking
    const moves = list(userId)
    const original = moves[id]?.original ?? { title, roomId, date, startTime, endTime }
    if (slotFields.every(key => original[key] === placement[key])) {
      remove(userId, [id])
    } else {
      save(userId, { ...moves, [id]: { original, placement } })
    }
  }

  function clear (userId: string) {
    save(userId, {})
  }

  return { list, stage, remove, clear }
})
