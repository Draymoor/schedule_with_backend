import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate, events } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { weekStart } from '../src/lib/calendar.ts'

import type { BookingBatchResult, MyBookingsResponse, OrganizerBooking } from '../src/types/schedule.ts'

const bookingsUrl = '/api/me/bookings'
const reviewUrl = '/api/organizer/bookings'
const weekQuery = `?weekStart=${weekStart(demoDate)}`
const slot = { roomId: 'a101', date: demoDate, startTime: '09:15', endTime: '12:15' }
const input = { requestId: 'change-seminar', replacesEventId: 'seminar', title: 'Открытый семинар', slots: [slot] }
const submit = { method: 'POST', url: bookingsUrl, payload: input } as const

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

test('a change request enters review and reports only conflicts with other events', async t => {
  const server = startServer(t)
  const anna = await login(server)
  const ivan = await login(server, 'ivan')
  const schedule = await read(server, '/api/schedule' + weekQuery)

  const response = await server.inject({ ...submit, cookies: anna })
  assert.equal(response.statusCode, 201)
  const { bookings, conflicts } = response.json<BookingBatchResult>()
  assert.equal(bookings.length, 1)
  const [change] = bookings
  assert.ok(change)
  assert.notEqual(change.id, input.replacesEventId)
  assert.equal(change.replacesEventId, input.replacesEventId)
  assert.equal(change.status, 'pending')
  assert.equal(change.eventId, undefined)
  assert.deepEqual(publicationItem(change).original, { ...slot, title: input.title })
  assert.deepEqual(conflicts, [{ bookingId: change.id, events: events.filter(event => event.id === 'workshop') }])

  const own = await read<MyBookingsResponse>(server, bookingsUrl, anna)
  assert.deepEqual(own.bookings.find(item => item.id === change.id), change)
  const review = await read<OrganizerBooking[]>(server, reviewUrl + weekQuery, ivan)
  assert.equal(review.find(item => item.id === change.id)?.replacesEventId, input.replacesEventId)
  const currentSchedule = await read(server, '/api/schedule' + weekQuery)
  assert.deepEqual(currentSchedule, schedule)
})

test('a change request requires a session and ownership of the published event', async t => {
  const server = startServer(t)
  const guest = await server.inject(submit)
  assert.equal(guest.statusCode, 401)

  const cookies = await login(server)
  const before = await read(server, bookingsUrl, cookies)
  for (const replacesEventId of ['meeting', 'lecture', 'missing']) {
    const response = await server.inject({ ...submit, cookies, payload: { ...input, replacesEventId } })
    assert.equal(response.statusCode, 404, replacesEventId)
  }
  const after = await read(server, bookingsUrl, cookies)
  assert.deepEqual(after, before)
})

test('a change request requires one slot and a nonempty string event ID', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const before = await read(server, bookingsUrl, cookies)
  for (const invalid of [
    { replacesEventId: '' }, { replacesEventId: ' ' }, { replacesEventId: null }, { replacesEventId: 123 },
    { slots: [] }, { slots: [slot, { ...slot, roomId: 'a102' }] },
  ]) {
    const response = await server.inject({ ...submit, cookies, payload: { ...input, ...invalid } })
    assert.equal(response.statusCode, 400, JSON.stringify(invalid))
  }
  const after = await read(server, bookingsUrl, cookies)
  assert.deepEqual(after, before)
})

for (const action of ['withdraw', 'reject'] as const) {
  test(`${action} closes the change request and preserves the published event`, async t => {
    const server = startServer(t)
    const anna = await login(server)
    const ivan = await login(server, 'ivan')
    const schedule = await read(server, '/api/schedule' + weekQuery)

    const created = await server.inject({ ...submit, cookies: anna })
    assert.equal(created.statusCode, 201)
    const change = created.json<BookingBatchResult>().bookings[0]!
    const { original } = publicationItem(change)
    const route = action === 'withdraw' ? bookingsUrl : reviewUrl
    const cookies = action === 'withdraw' ? anna : ivan
    const decision = await server.inject({
      method: 'POST', url: `${route}/${change.id}/${action}`, cookies, payload: { original },
    })
    assert.equal(decision.statusCode, 200)

    const retry = await server.inject({ ...submit, cookies: anna })
    assert.equal(retry.statusCode, 201)
    assert.deepEqual(retry.json(), created.json())
    const changedTarget = await server.inject({
      ...submit, cookies: anna, payload: { ...input, replacesEventId: 'workshop' },
    })
    assert.equal(changedTarget.statusCode, 409)

    const history = await read<MyBookingsResponse>(server, bookingsUrl, anna)
    const status = action === 'withdraw' ? 'cancelled' : 'rejected'
    assert.deepEqual(history.bookings.filter(item => item.replacesEventId === input.replacesEventId), [{ ...change, status }])
    const review = await read<OrganizerBooking[]>(server, reviewUrl + weekQuery, ivan)
    assert.ok(review.every(item => item.id !== change.id))
    const currentSchedule = await read(server, '/api/schedule' + weekQuery)
    assert.deepEqual(currentSchedule, schedule)
  })
}
