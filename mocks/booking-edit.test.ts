import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import { demoDate, rooms, users } from './data.ts'
import { createMockServer } from './server.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingEditInput, BookingEditResponse, ScheduleBooking } from '../src/types/schedule.ts'

const bookingId = 'study-group'
const url = `/api/me/bookings/${bookingId}`
const input: BookingEditInput = {
  title: 'Встреча группы',
  roomId: 'b201',
  date: shiftDate(demoDate, 7),
  startTime: '23:45',
  endTime: '24:00',
}

function startServer (t: TestContext) {
  const server = createMockServer()
  t.after(() => server.close())
  return server
}

async function login (server: ReturnType<typeof createMockServer>, name = 'anna') {
  const response = await server.inject({
    method: 'POST',
    url: '/api/login',
    payload: { login: name, password: `${name}123` },
  })
  assert.equal(response.statusCode, 200)
  const cookie = response.cookies.find(cookie => cookie.name === 'schedule_session')!
  return { schedule_session: cookie.value }
}

test('only the owner can load and change their booking', async t => {
  const server = startServer(t)
  const otherUser = await login(server, 'admin')
  for (const method of ['GET', 'PATCH'] as const) {
    const request = { method, url, payload: method === 'PATCH' ? input : undefined }
    const guest = await server.inject(request)
    const foreign = await server.inject({ ...request, cookies: otherUser })
    const missing = await server.inject({ ...request, url: '/api/me/bookings/missing', cookies: otherUser })
    assert.equal(guest.statusCode, 401)
    assert.equal(foreign.statusCode, 404)
    assert.equal(missing.statusCode, 404)
    assert.deepEqual(foreign.json(), missing.json())
  }

  const cookies = await login(server)
  const detail = await server.inject({ url, cookies })
  assert.equal(detail.statusCode, 200)
  const owner = users.find(user => user.login === 'anna')!
  assert.deepEqual(detail.json(), { rooms, booking: owner.bookings.find(booking => booking.id === bookingId) })
})

test('invalid edits leave the stored booking unchanged', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const before = await server.inject({ url, cookies })
  const invalid = [
    {},
    { ...input, title: '   ' },
    { ...input, roomId: 'unknown' },
    { ...input, date: '2027-02-29' },
    { ...input, date: '2028-2-29' },
    { ...input, startTime: '00:00', endTime: '00:14' },
    { ...input, startTime: '00:15', endTime: '00:15' },
    { ...input, startTime: '00:16', endTime: '00:15' },
    { ...input, startTime: '24:00' },
    { ...input, startTime: '9:00' },
    { ...input, startTime: '00:60' },
    { ...input, endTime: '24:01' },
  ]
  for (const payload of invalid) {
    const response = await server.inject({ method: 'PATCH', url, cookies, payload })
    assert.equal(response.statusCode, 400, JSON.stringify(payload))
  }
  const after = await server.inject({ url, cookies })
  assert.deepEqual(after.json(), before.json())

  const payload = { ...input, date: '2028-02-29', startTime: '00:00', endTime: '00:15' }
  const leapDay = await server.inject({ method: 'PATCH', url, cookies, payload })
  assert.equal(leapDay.statusCode, 200)
})

test('moving a booking updates both weeks and a repeated save keeps a single entry', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const before = await server.inject({ url, cookies })
  const { booking } = before.json<BookingEditResponse>()
  const updated = { ...booking, ...input }
  for (let i = 0; i < 2; i++) {
    const saved = await server.inject({ method: 'PATCH', url, cookies, payload: input })
    assert.equal(saved.statusCode, 200)
    assert.deepEqual(saved.json(), updated)
  }

  const detail = await server.inject({ url, cookies })
  assert.deepEqual(detail.json(), { rooms, booking: updated })
  for (const [date, expected] of [[demoDate, []], [input.date, [updated]]] as const) {
    const weekly = await server.inject({ url: `/api/me/bookings?weekStart=${weekStart(date)}`, cookies })
    assert.equal(weekly.statusCode, 200)
    assert.deepEqual(weekly.json<ScheduleBooking[]>().filter(item => item.id === bookingId), expected)
  }

  const restartedServer = startServer(t)
  const newSession = await login(restartedServer)
  const seeded = await restartedServer.inject({ url, cookies: newSession })
  assert.deepEqual(seeded.json(), before.json())
})

test('the owner can read a confirmed booking but saving it returns a conflict', async t => {
  const owner = users.find(user => user.login === 'anna')!
  const seed = owner.bookings.find(booking => booking.id === bookingId)!
  const previousStatus = seed.status
  t.after(() => { seed.status = previousStatus })
  seed.status = 'confirmed'

  const server = startServer(t)
  const cookies = await login(server)
  const detail = await server.inject({ url, cookies })
  assert.equal(detail.statusCode, 200)
  assert.equal(detail.json<BookingEditResponse>().booking.status, 'confirmed')
  const save = await server.inject({ method: 'PATCH', url, cookies, payload: input })
  assert.equal(save.statusCode, 409)
  const unchanged = await server.inject({ url, cookies })
  assert.deepEqual(unchanged.json(), detail.json())
})
