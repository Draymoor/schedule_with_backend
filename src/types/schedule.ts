export interface ScheduleRoom {
  id: string
  name: string
}

export interface ScheduleEvent {
  id: string
  date: string
  roomId: string
  title: string
  startTime: string
  endTime: string
  ownerId: string | null
  responsible: string
}

export interface ScheduleBooking {
  id: string
  eventId?: string
  replacesEventId?: string
  date: string
  roomId: string
  title: string
  startTime: string
  endTime: string
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled'
}

export interface ActiveScheduleBooking extends ScheduleBooking {
  status: 'pending' | 'confirmed'
}

export interface OrganizerBooking extends ScheduleBooking {
  status: 'pending'
  applicantName: string
}

export type BookingEditInput = Pick<ScheduleBooking, 'title' | 'roomId' | 'date' | 'startTime' | 'endTime'>

export interface EventCreateInput extends BookingEditInput {
  requestId: string
  responsibleId?: string
}

export interface EventEditInput {
  original: BookingEditInput
  changes: BookingEditInput
}

export type BookingSlot = Omit<BookingEditInput, 'title'>

export interface BookingPlacementInput {
  original: BookingEditInput
  placement: BookingSlot
}

export interface PlacementBatchInput {
  requestId: string
  items: (BookingPlacementInput & { id: string })[]
}

export interface EventMoveResult {
  movedCount: number
}

export interface BookingPublicationResult {
  publishedCount: number
  affectedWeeks: string[]
}

export interface BookingBatchInput {
  requestId: string
  title: string
  slots: BookingSlot[]
  replacesEventId?: string
}

export interface BookingBatchResult {
  bookings: ScheduleBooking[]
  conflicts: { bookingId: string, events: ScheduleEvent[] }[]
}

export interface MyBookingsResponse {
  bookings: ScheduleBooking[]
  rooms: ScheduleRoom[]
}

export interface BookingEditResponse {
  booking: ScheduleBooking
  rooms: ScheduleRoom[]
}

interface ScheduleGridEvent extends ScheduleEvent {
  isMine: boolean
  hasConflict?: boolean
}

interface ScheduleGridRequest extends OrganizerBooking {
  hasConflict: boolean
}

export interface ScheduleGridDraft extends BookingSlot {
  id: string
  draftId: string
  slot: number | 'fields'
  title: string
  status: 'draft'
}

export type ScheduleGridItem = (ScheduleGridEvent | ActiveScheduleBooking | ScheduleGridRequest | ScheduleGridDraft) & {
  startMinutes: number
  endMinutes: number
}

export interface ScheduleDay {
  rooms: ScheduleRoom[]
  events: Extract<ScheduleGridItem, ScheduleEvent>[]
}

export interface ScheduleResponse {
  rooms: ScheduleRoom[]
  events: ScheduleEvent[]
}
