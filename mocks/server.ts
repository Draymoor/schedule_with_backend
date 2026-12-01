import { randomUUID } from 'node:crypto'
import Fastify, { type FastifyReply, type FastifyRequest, type FastifyServerOptions } from 'fastify'
import cookie from '@fastify/cookie'

import { events, rooms, users, type MockUser } from './data.ts'
import { localDate, weekStart } from '../src/lib/calendar.ts'

import type { ScheduleBooking, ScheduleResponse } from '../src/types/schedule.ts'
import type { LoginCredentials, SessionResponse } from '../src/types/session.ts'

const sessionCookie = 'schedule_session'
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax' } as const

interface WeekQuery {
  weekStart: string
}

const weeklyRoute = {
  schema: {
    querystring: {
      type: 'object',
      required: ['weekStart'],
      properties: {
        weekStart: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' },
      },
    },
  },
  async preHandler (request: FastifyRequest<{ Querystring: WeekQuery }>, reply: FastifyReply) {
    if (localDate(request.query.weekStart).weekday !== 1) {
      return reply.code(400).send({ message: 'Укажите дату понедельника в формате YYYY-MM-DD' })
    }
  },
}

function sessionResponse (user: MockUser | undefined): SessionResponse {
  return { user: user ? { id: user.id, login: user.login, name: user.name, role: user.role } : null }
}

export function createMockServer (options: FastifyServerOptions = {}) {
  const server = Fastify(options)
  const sessions = new Map<string, string>()

  server.register(cookie)
  server.addHook('onRequest', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
  })

  function currentUser (request: FastifyRequest) {
    const userId = sessions.get(request.cookies[sessionCookie] ?? '')
    return users.find(user => user.id === userId)
  }

  server.get<{ Reply: SessionResponse }>('/api/session', async request =>
    sessionResponse(currentUser(request))
  )

  server.post<{
    Body: LoginCredentials
    Reply: { 200: SessionResponse; 401: { message: string } }
  }>('/api/login', {
    schema: {
      body: {
        type: 'object',
        required: ['login', 'password'],
        properties: {
          login: { type: 'string', minLength: 1 },
          password: { type: 'string', minLength: 1 },
        },
      },
    },
  }, async (request, reply) => {
    const { login, password } = request.body
    const user = users.find(user => user.login === login && user.password === password)
    if (!user) return reply.code(401).send({ message: 'Неверный логин или пароль' })

    sessions.delete(request.cookies[sessionCookie] ?? '')
    const sessionId = randomUUID()
    sessions.set(sessionId, user.id)
    reply.setCookie(sessionCookie, sessionId, cookieOptions)
    return sessionResponse(user)
  })

  server.post<{ Reply: SessionResponse }>('/api/logout', async (request, reply) => {
    sessions.delete(request.cookies[sessionCookie] ?? '')
    reply.clearCookie(sessionCookie, cookieOptions)
    return { user: null }
  })

  server.get<{
    Querystring: WeekQuery
    Reply: ScheduleResponse
  }>('/api/schedule', weeklyRoute, async request => ({
    rooms,
    events: events.filter(event => weekStart(event.date) === request.query.weekStart),
  }))

  server.get<{
    Querystring: WeekQuery
    Reply: { 200: ScheduleBooking[]; 401: { message: string } }
  }>('/api/me/bookings', weeklyRoute, async (request, reply) => {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ message: 'Для просмотра бронирований нужно войти' })

    return user.bookings.filter(booking => weekStart(booking.date) === request.query.weekStart)
  })

  return server
}

if (import.meta.main) {
  const server = createMockServer({ logger: true })
  try {
    await server.listen({ host: '127.0.0.1', port: 3001 })
  } catch (error) {
    server.log.error(error)
    process.exitCode = 1
  }
}
