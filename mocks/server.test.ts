import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Settings } from 'luxon'

import type { ScheduleBooking, ScheduleResponse } from '../src/types/schedule.ts'

// Seed demo data on Sunday, January 3 in Moscow, while it is still Saturday in UTC.
const actualNow = Settings.now
Settings.now = () => Date.UTC(2027, 0, 2, 21)
const { createMockServer } = await import('./server.ts')
Settings.now = actualNow

const server = createMockServer()
after(() => server.close())

async function login () {
  const response = await server.inject({
    method: 'POST',
    url: '/api/login',
    payload: { login: 'anna', password: 'anna123' },
  })
  assert.equal(response.statusCode, 200)
  const cookie = response.cookies.find(cookie => cookie.name === 'schedule_session')!
  return { schedule_session: cookie.value }
}

test('schedule is public and the week includes Sunday across the year boundary', async () => {
  const url = '/api/schedule?weekStart=2026-12-28'
  const response = await server.inject(url)
  const cookies = await login()
  const signedIn = await server.inject({ url, cookies })

  assert.equal(response.statusCode, 200)
  assert.equal(signedIn.statusCode, 200)
  const schedule = response.json<ScheduleResponse>()
  assert.deepEqual(signedIn.json(), schedule)
  assert.deepEqual(Object.keys(schedule).sort(), ['events', 'rooms'])
  assert.equal(schedule.rooms.length, 4)
  assert.equal(schedule.events.length, 5)
  assert.ok(schedule.events.every(event => event.date === '2027-01-03'))
  assert.ok(schedule.events.every(event => schedule.rooms.some(room => room.id === event.roomId)))
})

test('the following Monday belongs to the new week for events and personal bookings', async () => {
  const cookies = await login()
  const previous = await server.inject({ url: '/api/me/bookings?weekStart=2026-12-28', cookies })
  const next = await server.inject({ url: '/api/me/bookings?weekStart=2027-01-04', cookies })
  const schedule = await server.inject('/api/schedule?weekStart=2027-01-04')

  assert.equal(previous.statusCode, 200)
  assert.equal(next.statusCode, 200)
  assert.equal(schedule.statusCode, 200)
  const mondayEvents = schedule.json<ScheduleResponse>().events
  const sundayBookings = previous.json<ScheduleBooking[]>()
  const mondayBookings = next.json<ScheduleBooking[]>()
  assert.deepEqual(mondayEvents.map(event => event.id), ['consultation'])
  assert.equal(mondayEvents[0]!.date, '2027-01-04')
  assert.deepEqual(sundayBookings.map(booking => booking.id), ['study-group'])
  assert.deepEqual(mondayBookings.map(booking => booking.id), ['late-project'])
  assert.equal(mondayBookings[0]!.date, '2027-01-04')
  assert.equal(mondayBookings[0]!.endTime, '24:00')
})

test('an empty week still returns the rooms and empty lists', async () => {
  const cookies = await login()
  const schedule = await server.inject('/api/schedule?weekStart=2027-01-11')
  const bookings = await server.inject({ url: '/api/me/bookings?weekStart=2027-01-11', cookies })

  assert.equal(schedule.statusCode, 200)
  assert.equal(bookings.statusCode, 200)
  const { rooms, events } = schedule.json<ScheduleResponse>()
  assert.equal(rooms.length, 4)
  assert.deepEqual(events, [])
  assert.deepEqual(bookings.json(), [])
})

test('weekly filters accept only one real Monday in YYYY-MM-DD format', async () => {
  const cookies = await login()
  const invalid = [
    '?date=2026-11-30', '?weekStart=2026-11-30&extra=1', '?weekStart=', '?weekStart=invalid', '?weekStart=2026-2-02',
    '?weekStart=2026-02-30', '?weekStart=2026-13-01', '?weekStart=2026-11-29',
    '?weekStart=2026-11-30T00:00:00', '?weekStart=2026-11-30&weekStart=2026-12-07',
  ]
  for (const path of ['/api/schedule', '/api/me/bookings']) {
    for (const query of invalid) {
      const url = path + query
      const response = await server.inject({ url, cookies })
      assert.equal(response.statusCode, 400, url)
    }

    const leapDay = await server.inject({ url: path + '?weekStart=2016-02-29', cookies })
    assert.equal(leapDay.statusCode, 200)
  }

  const missingWeek = await server.inject('/api/schedule')
  assert.equal(missingWeek.statusCode, 400)
})
