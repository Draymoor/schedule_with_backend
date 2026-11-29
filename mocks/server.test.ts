import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { DateTime } from 'luxon'

import { createMockServer } from './server.ts'
import { demoDate, tomorrow } from './data.ts'

import type { ScheduleResponse } from '../src/types/schedule.ts'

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

test('guests receive public rooms and events without personal bookings', async () => {
  const response = await server.inject(`/api/schedule?date=${demoDate}`)
  assert.equal(response.statusCode, 200)
  const schedule = response.json<ScheduleResponse>()

  assert.equal(schedule.rooms.length, 4)
  assert.equal(schedule.events.length, 5)
  assert.deepEqual(schedule.bookings, [])
})

test('schedule returns rooms, events and only the current user’s bookings for the requested day', async () => {
  const response = await server.inject({ url: `/api/schedule?date=${demoDate}`, cookies: await login() })
  assert.equal(response.statusCode, 200)
  const schedule = response.json<ScheduleResponse>()

  assert.equal(schedule.rooms.length, 4)
  assert.equal(schedule.events.length, 5)
  assert.ok(schedule.events.every(event => event.date === demoDate))
  assert.deepEqual(schedule.bookings.map(booking => booking.id), ['study-group'])
  assert.ok(schedule.bookings.every(booking => booking.date === demoDate))
  assert.ok([...schedule.events, ...schedule.bookings].every(item =>
    schedule.rooms.some(room => room.id === item.roomId)
  ))
})

test('changing the day selects different events and preserves a booking ending at 24:00', async () => {
  const response = await server.inject({ url: `/api/schedule?date=${tomorrow}`, cookies: await login() })
  assert.equal(response.statusCode, 200)
  const schedule = response.json<ScheduleResponse>()

  assert.deepEqual(schedule.events.map(event => event.id), ['consultation'])
  assert.deepEqual(schedule.bookings.map(booking => booking.id), ['late-project'])
  assert.equal(schedule.bookings[0]!.endTime, '24:00')
  assert.ok([...schedule.events, ...schedule.bookings].every(item => item.date === tomorrow))
})

test('a day without events still returns rooms and empty arrays', async () => {
  const date = DateTime.fromISO(demoDate, { zone: 'Europe/Moscow' }).plus({ days: 10 }).toISODate()
  const response = await server.inject({ url: `/api/schedule?date=${date}`, cookies: await login() })
  assert.equal(response.statusCode, 200)
  const schedule = response.json<ScheduleResponse>()

  assert.equal(schedule.rooms.length, 4)
  assert.deepEqual(schedule.events, [])
  assert.deepEqual(schedule.bookings, [])
})

test('the date is required and must be a real calendar day in YYYY-MM-DD format', async () => {
  for (const query of ['', '?date=', '?date=invalid', '?date=2026-2-01', '?date=2026-02-30', '?date=2026-13-01', '?date=2026-11-29T00:00:00', '?date=2026-11-29&date=2026-11-30']) {
    const response = await server.inject(`/api/schedule${query}`)
    assert.equal(response.statusCode, 400, query)
  }

  assert.equal((await server.inject('/api/schedule?date=2024-02-29')).statusCode, 200)
  assert.equal((await server.inject('/api/schedule?date=2025-02-29')).statusCode, 400)
})
