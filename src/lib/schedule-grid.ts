import type { ScheduleGridItem, ScheduleRoom } from '../types/schedule.ts'

export const hourHeight = 70

export function cardHeight ({ startMinutes, endMinutes }: Pick<ScheduleGridItem, 'startMinutes' | 'endMinutes'>) {
  return (endMinutes - startMinutes) / 60 * hourHeight - 4
}

interface OverlapGroup {
  startMinutes: number
  laneEnds: number[]
  cards: { item: ScheduleGridItem, lane: number }[]
}

export function groupRoomItems (dayItems: ScheduleGridItem[], roomId: string) {
  const items = dayItems.filter(item => item.roomId === roomId)
  const groups: OverlapGroup[] = []
  for (const item of items.sort((a, b) => a.startMinutes - b.startMinutes)) {
    let group = groups.at(-1)
    if (!group || group.laneEnds.every(end => end <= item.startMinutes)) {
      group = { startMinutes: item.startMinutes, laneEnds: [], cards: [] }
      groups.push(group)
    }

    const freeLane = group.laneEnds.findIndex(end => end <= item.startMinutes)
    const lane = freeLane === -1 ? group.laneEnds.length : freeLane
    group.laneEnds[lane] = item.endMinutes
    group.cards.push({ item, lane })
  }
  return groups
}

export function needsCompactList (dayItems: ScheduleGridItem[], rooms: ScheduleRoom[]) {
  return rooms.some(room => {
    const groups = groupRoomItems(dayItems, room.id)
    return groups.some(group =>
      group.laneEnds.length >= 4 || group.cards.some(({ item }) => cardHeight(item) < 36)
    )
  })
}
