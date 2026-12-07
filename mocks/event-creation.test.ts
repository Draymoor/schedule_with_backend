import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate } from './data.ts'
import { login, startServer } from './test-utils.ts'
import { weekStart } from '../src/lib/calendar.ts'

import type { ScheduleEvent, ScheduleResponse } from '../src/types/schedule.ts'

const route = '/api/organizer/events'
const request = { method: 'POST', url: route } as const
const weekQuery = `?weekStart=${weekStart(demoDate)}`
const fields = { title: 'Вечерний семинар', date: demoDate, roomId: 'b201', startTime: '23:45', endTime: '24:00' }
const input = { ...fields, requestId: 'create-seminar' }

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

test('only an organizer can create a public event', async t => {
  const server = startServer(t)
  const guest = await server.inject({ ...request, payload: input })
  assert.equal(guest.statusCode, 401)

  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const denied = await server.inject({ ...request, cookies, payload: input })
    assert.equal(denied.statusCode, 403, name)
  }

  const cookies = await login(server, 'ivan')
  const created = await server.inject({ ...request, cookies, payload: input })
  assert.equal(created.statusCode, 201)
  const event = created.json<ScheduleEvent>()
  assert.ok(event.id)
  assert.deepEqual(event, { ...fields, id: event.id, ownerId: 'ivan', responsible: 'Иван Соколов' })

  const schedule = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  assert.deepEqual(schedule.events.filter(item => item.id === event.id), [event])
})

test('assigning an event over a pending request preserves the bookings and the review queue', async t => {
  const server = startServer(t)
  const organizer = await login(server, 'ivan')
  const owner = await login(server)
  const bookings = await read(server, '/api/me/bookings', owner)
  const organizerBookings = await read(server, '/api/me/bookings', organizer)
  const queueUrl = '/api/organizer/bookings' + weekQuery
  const queue = await read(server, queueUrl, organizer)
  const slot = { ...fields, roomId: 'a102', startTime: '16:00', endTime: '17:30' }
  const response = await server.inject({
    ...request, cookies: organizer, payload: { ...slot, requestId: 'assign', responsibleId: 'anna' },
  })
  assert.equal(response.statusCode, 201)
  const event = response.json<ScheduleEvent>()
  assert.deepEqual(event, { ...slot, id: event.id, ownerId: 'anna', responsible: 'Анна Смирнова' })

  const currentBookings = await read(server, '/api/me/bookings', owner)
  const currentOrganizerBookings = await read(server, '/api/me/bookings', organizer)
  const currentQueue = await read(server, queueUrl, organizer)
  assert.deepEqual(currentBookings, bookings)
  assert.deepEqual(currentOrganizerBookings, organizerBookings)
  assert.deepEqual(currentQueue, queue)
})

test('invalid data and occupied slots preserve the schedule and the request ID can be reused', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const url = '/api/schedule' + weekQuery
  const before = await read<ScheduleResponse>(server, url)
  for (const invalid of [
    { requestId: ' ' }, { title: '' }, { date: '2027-02-29' }, { roomId: 'unknown' },
    { responsibleId: 'unknown' }, { startTime: '24:00' }, { endTime: '24:01' }, { startTime: '23:46' },
  ]) {
    const result = await server.inject({ ...request, cookies, payload: { ...input, ...invalid } })
    assert.equal(result.statusCode, 400, JSON.stringify(invalid))
  }
  const occupied = await server.inject({
    ...request, cookies, payload: { ...input, roomId: 'a101', startTime: '10:15', endTime: '11:00' },
  })
  assert.equal(occupied.statusCode, 409)
  const after = await read<ScheduleResponse>(server, url)
  assert.deepEqual(after, before)

  const adjacent = await server.inject({
    ...request, cookies, payload: { ...input, roomId: 'a101', startTime: '10:30', endTime: '12:00' },
  })
  assert.equal(adjacent.statusCode, 201)
})

test('retries return the original event without undoing a later edit or cancellation', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const create = { ...request, cookies, payload: input }
  const [first, repeated] = await Promise.all([server.inject(create), server.inject(create)])
  assert.equal(first.statusCode, 201)
  assert.equal(repeated.statusCode, 201)
  const event = first.json<ScheduleEvent>()
  assert.deepEqual(repeated.json(), event)

  const eventUrl = `${route}/${event.id}`
  const changes = { ...fields, title: 'Обновлённый семинар' }
  const edit = await server.inject({ method: 'PATCH', url: eventUrl, cookies, payload: { original: fields, changes } })
  assert.equal(edit.statusCode, 200)
  const retry = await server.inject(create)
  assert.equal(retry.statusCode, 201)
  assert.deepEqual(retry.json(), event)
  const conflict = await server.inject({ ...create, payload: { ...input, title: 'Другое мероприятие' } })
  assert.equal(conflict.statusCode, 409)

  const cancel = await server.inject({ method: 'POST', url: eventUrl + '/cancel', cookies, payload: { original: changes } })
  assert.equal(cancel.statusCode, 200)
  const newSession = await login(server, 'ivan')
  const afterCancel = await server.inject({ ...create, cookies: newSession })
  assert.equal(afterCancel.statusCode, 201)
  assert.deepEqual(afterCancel.json(), event)
  const schedule = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  assert.ok(schedule.events.every(item => item.id !== event.id && item.title !== event.title))
})
