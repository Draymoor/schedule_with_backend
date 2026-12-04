import assert from 'node:assert/strict'
import type { TestContext } from 'node:test'

import { createMockServer } from './server.ts'

import type { BookingEditInput } from '../src/types/schedule.ts'

export function publicationItem ({ id, title, roomId, date, startTime, endTime }: BookingEditInput & { id: string }) {
  const placement = { roomId, date, startTime, endTime }
  return { id, original: { title, ...placement }, placement }
}

export function startServer (t: TestContext) {
  const server = createMockServer()
  t.after(() => server.close())
  return server
}

export async function login (server: ReturnType<typeof createMockServer>, name = 'anna') {
  const response = await server.inject({
    method: 'POST',
    url: '/api/login',
    payload: { login: name, password: `${name}123` },
  })
  assert.equal(response.statusCode, 200)
  const cookie = response.cookies.find(cookie => cookie.name === 'schedule_session')!
  return { schedule_session: cookie.value }
}
