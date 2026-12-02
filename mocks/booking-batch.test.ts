import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate, events, rooms, users } from './data.ts'
import { login, startServer } from './test-utils.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingBatchInput, BookingBatchResult, MyBookingsResponse, ScheduleBooking } from '../src/types/schedule.ts'

const url = '/api/me/bookings'
const nextWeek = shiftDate(demoDate, 7)
const slot = { roomId: 'a101', date: demoDate, startTime: '09:15', endTime: '12:15' }
const input: BookingBatchInput = {
  requestId: 'test-request',
  title: 'Встреча кафедры',
  slots: [
    slot,
    { ...slot, startTime: '10:30', endTime: '12:00' },
    { ...slot, roomId: 'b202' },
    { ...slot, date: nextWeek },
  ],
}

test('all-dates bookings and submission require a session, and the list is private', async t => {
  const server = startServer(t)
  const guestList = await server.inject(url)
  const guestPost = await server.inject({ method: 'POST', url, payload: input })
  assert.equal(guestList.statusCode, 401)
  assert.equal(guestPost.statusCode, 401)

  for (const user of users) {
    const cookies = await login(server, user.login)
    const list = await server.inject({ url, cookies })
    assert.equal(list.statusCode, 200)
    assert.deepEqual(list.json(), { rooms, bookings: user.bookings })
  }
})

test('each submitted slot is an editable pending booking in its week, including conflicting slots', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const created = await server.inject({ method: 'POST', url, cookies, payload: input })
  assert.equal(created.statusCode, 201)
  const { bookings, conflicts } = created.json<BookingBatchResult>()
  assert.equal(bookings.length, input.slots.length)
  assert.equal(new Set(bookings.map(booking => booking.id)).size, bookings.length)
  for (const [index, booking] of bookings.entries()) {
    assert.match(booking.id, /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)
    assert.deepEqual(booking, { ...input.slots[index], title: input.title, id: booking.id, status: 'pending' })
  }
  assert.deepEqual(conflicts, [{
    bookingId: bookings[0]!.id,
    events: events.filter(event => event.id === 'seminar' || event.id === 'workshop'),
  }])

  const allDates = await server.inject({ url, cookies })
  const allBookings = allDates.json<MyBookingsResponse>().bookings
  for (const date of [demoDate, nextWeek]) {
    const weekly = await server.inject({ url: `${url}?weekStart=${weekStart(date)}`, cookies })
    const added = weekly.json<ScheduleBooking[]>().filter(booking => booking.title === input.title)
    assert.deepEqual(added, bookings.filter(booking => booking.date === date))
    for (const booking of added) assert.deepEqual(allBookings.find(item => item.id === booking.id), booking)
  }

  const firstUrl = `${url}/${bookings[0]!.id}`
  const edited = await server.inject({ method: 'PATCH', url: firstUrl, cookies, payload: { ...slot, title: 'Новое название' } })
  assert.equal(edited.statusCode, 200)
  const otherBooking = await server.inject({ url: `${url}/${bookings[1]!.id}`, cookies })
  assert.deepEqual(otherBooking.json().booking, bookings[1])
})

test('invalid submissions leave all bookings unchanged and the request ID reusable', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const before = await server.inject({ url, cookies })
  for (const payload of [
    {}, { ...input, requestId: ' ' }, { ...input, title: '' }, { ...input, slots: [] },
    { ...input, slots: [slot, { ...slot, roomId: 'missing' }] },
    { ...input, slots: [slot, { ...slot, date: '2027-02-29' }] },
    { ...input, slots: [slot, { ...slot, startTime: '23:50', endTime: '24:00' }] },
  ]) {
    const response = await server.inject({ method: 'POST', url, cookies, payload })
    assert.equal(response.statusCode, 400, JSON.stringify(payload))
  }
  const unchanged = await server.inject({ url, cookies })
  assert.deepEqual(unchanged.json(), before.json())

  const corrected = await server.inject({ method: 'POST', url, cookies, payload: input })
  assert.equal(corrected.statusCode, 201)
})

test('retries return the original result, scoped to this user and server instance', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const submit = { method: 'POST', url, cookies, payload: input } as const
  const [first, concurrentRetry] = await Promise.all([server.inject(submit), server.inject(submit)])
  assert.equal(first.statusCode, 201)
  assert.equal(concurrentRetry.statusCode, 201)
  assert.deepEqual(concurrentRetry.json(), first.json())

  const { bookings } = first.json<BookingBatchResult>()
  const edited = await server.inject({
    method: 'PATCH', url: `${url}/${bookings[0]!.id}`, cookies, payload: { ...slot, title: 'Редакция' },
  })
  assert.equal(edited.statusCode, 200)
  const retry = await server.inject({ ...submit, payload: { slots: input.slots, title: input.title, requestId: input.requestId } })
  assert.equal(retry.statusCode, 201)
  assert.deepEqual(retry.json(), first.json())

  const changed = await server.inject({ ...submit, payload: { ...input, slots: [slot] } })
  assert.equal(changed.statusCode, 409)
  const all = await server.inject({ url, cookies })
  const originalCount = users.find(user => user.login === 'anna')!.bookings.length
  assert.equal(all.json<MyBookingsResponse>().bookings.length, originalCount + bookings.length)

  const otherUser = await login(server, 'ivan')
  const independent = await server.inject({ ...submit, cookies: otherUser })
  assert.equal(independent.statusCode, 201)
  assert.notEqual(independent.json<BookingBatchResult>().bookings[0]!.id, bookings[0]!.id)

  const restartedServer = startServer(t)
  const newSession = await login(restartedServer)
  const afterRestart = await restartedServer.inject({ ...submit, cookies: newSession })
  assert.equal(afterRestart.statusCode, 201)
  assert.notEqual(afterRestart.json<BookingBatchResult>().bookings[0]!.id, bookings[0]!.id)
})
