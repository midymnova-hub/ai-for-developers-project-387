import { vi } from 'vitest'
import type { Booking, BookingCreate, MeetingType, Slot } from '../sdk'

export type SlotsFixture = Slot[] | { status: number; message: string }
export type BookingsFixture = Booking[] | { status: number; message: string }

export type InstallFetchMockOptions = {
  meetingTypesLoadErrorOnce?: { status: number; message: string }
}

export function installFetchMock(
  initial: MeetingType[] = [],
  slotsByType: Record<string, SlotsFixture> = {},
  bookingsFixture: BookingsFixture = [],
  options: InstallFetchMockOptions = {},
) {
  const meetingTypes = [...initial]
  let nextId = meetingTypes.length + 1
  let meetingTypesLoadError = options.meetingTypesLoadErrorOnce ?? null
  const slots = new Map<string, Slot[]>()
  const slotErrors = new Map<string, { status: number; message: string }>()
  for (const [id, fixture] of Object.entries(slotsByType)) {
    if (Array.isArray(fixture)) {
      slots.set(
        id,
        fixture.map((slot) => ({ ...slot })),
      )
    } else {
      slotErrors.set(id, fixture)
    }
  }
  const bookings: Booking[] = Array.isArray(bookingsFixture)
    ? bookingsFixture.map((booking) => ({ ...booking }))
    : []
  const bookingsError = Array.isArray(bookingsFixture) ? null : bookingsFixture

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/api/meeting-types') {
      if (meetingTypesLoadError !== null) {
        const loadError = meetingTypesLoadError
        meetingTypesLoadError = null
        return Response.json({ message: loadError.message }, { status: loadError.status })
      }
      return Response.json(meetingTypes)
    }

    const slotsMatch = url.pathname.match(/^\/api\/meeting-types\/([^/]+)\/slots$/)
    if (request.method === 'GET' && slotsMatch !== null) {
      const id = decodeURIComponent(slotsMatch[1])
      const slotError = slotErrors.get(id)
      if (slotError !== undefined) {
        return Response.json({ message: slotError.message }, { status: slotError.status })
      }
      if (!meetingTypes.some((meetingType) => meetingType.id === id)) {
        return Response.json({ message: 'meeting type not found' }, { status: 404 })
      }
      return Response.json(slots.get(id) ?? [])
    }

    if (request.method === 'GET' && url.pathname === '/api/bookings') {
      if (bookingsError !== null) {
        return Response.json(
          { message: bookingsError.message },
          { status: bookingsError.status },
        )
      }
      const upcoming = [...bookings].sort(
        (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
      )
      return Response.json(upcoming)
    }

    if (request.method === 'POST' && url.pathname === '/api/bookings') {
      const body = (await request.json()) as Partial<BookingCreate>
      const guestName = (body.guestName ?? '').trim()
      const guestContact = (body.guestContact ?? '').trim()
      if (guestName === '' || guestContact === '') {
        return Response.json({ message: 'guest name and contact are required' }, { status: 400 })
      }
      const meetingType = meetingTypes.find((item) => item.id === body.meetingTypeId)
      if (meetingType === undefined) {
        return Response.json({ message: 'meeting type not found' }, { status: 404 })
      }
      const typeSlots = slots.get(meetingType.id) ?? []
      const slot = typeSlots.find((item) => item.start === body.start)
      if (slot === undefined) {
        return Response.json({ message: 'slot is unavailable' }, { status: 409 })
      }
      const created: Booking = {
        id: `bk-${bookings.length + 1}`,
        meetingTypeId: meetingType.id,
        meetingTypeName: meetingType.title,
        start: slot.start,
        end: slot.end,
        guestName,
        guestContact,
      }
      bookings.push(created)
      for (const [id, list] of slots) {
        slots.set(
          id,
          list.filter(
            (item) =>
              !(new Date(item.start) < new Date(slot.end) && new Date(slot.start) < new Date(item.end)),
          ),
        )
      }
      return Response.json(created, { status: 201 })
    }

    if (request.method === 'POST' && url.pathname === '/api/meeting-types') {
      const body = (await request.json()) as {
        title?: string
        description?: string
        durationMinutes?: number
      }
      const title = (body.title ?? '').trim()
      if (title === '') {
        return Response.json({ message: 'title is required' }, { status: 400 })
      }
      const durationMinutes = body.durationMinutes ?? 0
      if (!Number.isInteger(durationMinutes) || durationMinutes <= 0 || durationMinutes > 540) {
        return Response.json(
          { message: 'duration must be between 1 and 540 minutes' },
          { status: 400 },
        )
      }
      const created: MeetingType = {
        id: `mt-${nextId++}`,
        title,
        description: (body.description ?? '').trim(),
        durationMinutes,
      }
      meetingTypes.push(created)
      return Response.json(created, { status: 201 })
    }

    return Response.json({ message: 'not found' }, { status: 404 })
  })

  vi.stubGlobal('fetch', fetchMock)
  return { meetingTypes, fetchMock, bookings }
}
