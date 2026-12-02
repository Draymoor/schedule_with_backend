import type { BookingSlot } from './schedule.ts'

export interface BookingDraft {
  id: string
  title: string
  fields: BookingSlot
  slots: BookingSlot[]
  editingIndex: number | null
  requestId?: string
}
