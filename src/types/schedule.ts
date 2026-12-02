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
  responsible: string
}

export interface ScheduleGridEvent extends ScheduleEvent {
  startMinutes: number
  endMinutes: number
}

export interface ScheduleBooking {
  id: string
  date: string
  roomId: string
  title: string
  startTime: string
  endTime: string
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled'
}

export interface ScheduleResponse {
  rooms: ScheduleRoom[]
  events: ScheduleEvent[]
}
