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
