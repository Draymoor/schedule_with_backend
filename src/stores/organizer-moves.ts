import { shallowReactive } from 'vue'
import { defineStore } from 'pinia'
import { z } from 'zod'

import { bookingEditSchema, bookingSlotSchema, sameSlot, slotFields } from '../lib/booking-form.ts'

import type { BookingEditInput, BookingPlacementInput, BookingSlot, PlacementBatchInput } from '../types/schedule.ts'

type Scope = 'review' | 'events'
type Moves = Record<string, BookingPlacementInput>
interface MoveState {
  moves: Moves
  requestId?: string
}

const moveSchema = z.object({ original: bookingEditSchema, placement: bookingSlotSchema })
  .refine(({ original, placement }) => original.date === placement.date)
const movesSchema = z.record(z.string(), moveSchema)
const eventStateSchema = z.object({ moves: movesSchema, requestId: z.string().min(1).optional() })

function storageKey (userId: string, scope: Scope) {
  return `organizer-moves:${scope}:${encodeURIComponent(userId)}`
}

function readState (key: string, scope: Scope): MoveState {
  try {
    const raw = sessionStorage.getItem(key)
    if (raw) {
      const data: unknown = JSON.parse(raw)
      if (scope === 'events') {
        const result = eventStateSchema.safeParse(data)
        if (result.success) return result.data
      } else {
        const result = movesSchema.safeParse(data)
        if (result.success) return { moves: result.data }
      }
    }
  } catch {
    // При недоступном хранилище расстановка работает в памяти вкладки.
  }
  return { moves: {} }
}

export const useOrganizerMovesStore = defineStore('organizer-moves', () => {
  const states = shallowReactive(new Map<string, MoveState>())

  function state (userId: string, scope: Scope) {
    const key = storageKey(userId, scope)
    let current = states.get(key)
    if (!current) {
      current = readState(key, scope)
      states.set(key, current)
    }
    return current
  }

  function save (userId: string, scope: Scope, moves: Moves, requestId?: string) {
    const key = storageKey(userId, scope)
    const current = { moves, requestId }
    states.set(key, current)
    try {
      if (Object.keys(moves).length) {
        sessionStorage.setItem(key, JSON.stringify(scope === 'events' ? current : moves))
      } else {
        sessionStorage.removeItem(key)
      }
    } catch {
      // Текущая расстановка доступна в памяти вкладки.
    }
  }

  function remove (userId: string, scope: Scope, ids: string[]) {
    const current = state(userId, scope)
    if (!ids.some(id => Object.hasOwn(current.moves, id))) return

    const moves = { ...current.moves }
    for (const id of ids) delete moves[id]
    save(userId, scope, moves)
  }

  function stage (userId: string, scope: Scope, item: BookingEditInput & { id: string }, placement: BookingSlot) {
    const { id, title } = item
    const { moves } = state(userId, scope)
    const original = moves[id]?.original ?? { title, ...slotFields(item) }
    if (sameSlot(original, placement)) {
      remove(userId, scope, [id])
    } else if (!moves[id] || !sameSlot(moves[id].placement, placement)) {
      save(userId, scope, { ...moves, [id]: { original, placement } })
    }
  }

  function clear (userId: string, scope: Scope) {
    save(userId, scope, {})
  }

  function beginApply (userId: string): PlacementBatchInput {
    const { moves, requestId } = state(userId, 'events')
    const id = requestId ?? crypto.randomUUID()
    if (!requestId) save(userId, 'events', moves, id)
    return { requestId: id, items: Object.entries(moves).map(([id, move]) => ({ id, ...move })) }
  }

  function finishApply (userId: string, input: PlacementBatchInput, applied: boolean) {
    const current = state(userId, 'events')
    if (current.requestId !== input.requestId) return
    save(userId, 'events', applied ? {} : current.moves)
  }

  return { state, stage, remove, clear, beginApply, finishApply }
})
