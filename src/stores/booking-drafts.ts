import { shallowReactive } from 'vue'
import { defineStore } from 'pinia'
import { z } from 'zod'

import type { BookingDraft } from '../types/booking-draft.ts'

// Незавершённый интервал тоже должен пережить перезагрузку формы.
const slot = z.object({
  date: z.string(),
  roomId: z.string(),
  startTime: z.string(),
  endTime: z.string(),
})
const slotIndex = z.number().int().nonnegative().nullable()
const draftSchema = z.object({
  id: z.string(),
  title: z.string(),
  fields: slot,
  slots: z.array(slot),
  editingIndex: slotIndex,
  pendingEdits: z.array(z.object({ index: slotIndex, fields: slot })).optional(),
  requestId: z.string().optional(),
})

function keyPrefix (userId: string) {
  return `booking-draft:${encodeURIComponent(userId)}:`
}

function readDrafts (userId: string) {
  const drafts: BookingDraft[] = []
  const prefix = keyPrefix(userId)
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      try {
        const raw = localStorage.getItem(key)
        if (!raw) continue
        const result = draftSchema.safeParse(JSON.parse(raw))
        if (result.success && key === prefix + result.data.id) drafts.push(result.data)
      } catch {
        // Остальные черновики доступны, даже если одна запись повреждена.
      }
    }
  } catch {
    // При недоступном хранилище форма работает в памяти вкладки.
  }
  return drafts
}

export const useBookingDraftStore = defineStore('booking-drafts', () => {
  const byUser = shallowReactive(new Map<string, BookingDraft[]>())
  const unsavedKeys = new Set<string>()

  function list (userId: string) {
    let drafts = byUser.get(userId)
    if (!drafts) {
      drafts = readDrafts(userId)
      byUser.set(userId, drafts)
    }
    return drafts
  }

  function save (userId: string, draft: BookingDraft): boolean {
    const drafts = list(userId)
    const key = keyPrefix(userId) + draft.id

    byUser.set(userId, [draft, ...drafts.filter(item => item.id !== draft.id)])
    try {
      localStorage.setItem(key, JSON.stringify(draft))
      unsavedKeys.delete(key)
      return true
    } catch {
      unsavedKeys.add(key)
      return false
    }
  }

  function hasUnsavedChanges (userId: string, id: string) {
    return unsavedKeys.has(keyPrefix(userId) + id)
  }

  function remove (userId: string, id: string) {
    const key = keyPrefix(userId) + id
    byUser.set(userId, list(userId).filter(draft => draft.id !== id))
    unsavedKeys.delete(key)
    try {
      localStorage.removeItem(key)
    } catch {
      // Запись уже удалена из памяти вкладки.
    }
  }

  return { list, save, hasUnsavedChanges, remove }
})
