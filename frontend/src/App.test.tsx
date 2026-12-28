import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createBooking, type Booking, type MeetingType } from './sdk'
import { setupFixedClock } from './test/clock'
import { installFetchMock } from './test/mockApi'

setupFixedClock()

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderAppAt(path: string) {
  window.history.replaceState(null, '', path)
  return render(<App />)
}

describe('App', () => {
  it('shows meeting types loaded from the API', async () => {
    installFetchMock([
      {
        id: 'mt-1',
        title: 'Звонок с клиентом',
        description: 'Обсуждение проекта',
        durationMinutes: 30,
      },
    ])

    renderAppAt('/owner')

    expect(await screen.findByText('Звонок с клиентом')).toBeInTheDocument()
    expect(screen.getByText('Обсуждение проекта')).toBeInTheDocument()
    expect(screen.getByText('30 минут')).toBeInTheDocument()
  })

  it('creates a meeting type and immediately shows it in the list', async () => {
    const user = userEvent.setup()
    const { meetingTypes } = installFetchMock()

    renderAppAt('/owner')
    expect(await screen.findByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Название'), 'Знакомство')
    await user.type(screen.getByLabelText('Описание'), 'Короткий звонок')
    await user.type(screen.getByLabelText('Длительность, минут'), '30')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const list = screen.getByRole('list', { name: 'Список типов встреч' })
    expect(await within(list).findByText('Знакомство')).toBeInTheDocument()
    expect(within(list).getByText('Короткий звонок')).toBeInTheDocument()
    expect(within(list).getByText('30 минут')).toBeInTheDocument()
    expect(screen.getByLabelText('Название')).toHaveValue('')
    expect(screen.getByLabelText('Описание')).toHaveValue('')
    expect(screen.getByLabelText('Длительность, минут')).toHaveValue(null)
    expect(meetingTypes).toHaveLength(1)
  })

  it('keeps meeting types visible after the screen is reopened', async () => {
    const { meetingTypes } = installFetchMock()
    meetingTypes.push({
      id: 'mt-1',
      title: 'Звонок с клиентом',
      description: 'Обсуждение проекта',
      durationMinutes: 45,
    })

    const first = renderAppAt('/owner')
    expect(await screen.findByText('Звонок с клиентом')).toBeInTheDocument()
    first.unmount()

    renderAppAt('/owner')
    expect(await screen.findByText('Звонок с клиентом')).toBeInTheDocument()
    expect(screen.getByText('45 минут')).toBeInTheDocument()
  })

  it('shows a localized validation error from the API and preserves form values', async () => {
    const user = userEvent.setup()
    const { meetingTypes } = installFetchMock()

    renderAppAt('/owner')
    expect(await screen.findByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Название'), 'Звонок')
    await user.type(screen.getByLabelText('Описание'), 'Важная встреча')
    await user.type(screen.getByLabelText('Длительность, минут'), '0')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Длительность должна быть от 1 до 540 минут')
    expect(screen.getByLabelText('Название')).toHaveValue('Звонок')
    expect(screen.getByLabelText('Описание')).toHaveValue('Важная встреча')
    expect(screen.getByLabelText('Длительность, минут')).toHaveValue(0)
    expect(meetingTypes).toHaveLength(0)
  })

  it('shows a localized validation error for an empty title without losing the description', async () => {
    const user = userEvent.setup()
    const { meetingTypes } = installFetchMock()

    renderAppAt('/owner')
    expect(await screen.findByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Описание'), 'Описание останется')
    await user.type(screen.getByLabelText('Длительность, минут'), '30')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Укажите название встречи')
    expect(screen.getByLabelText('Описание')).toHaveValue('Описание останется')
    expect(screen.getByLabelText('Длительность, минут')).toHaveValue(30)
    expect(meetingTypes).toHaveLength(0)
  })

  it('clears a previous meeting types load error after a successful create', async () => {
    const user = userEvent.setup()
    installFetchMock([], {}, [], {
      meetingTypesLoadErrorOnce: { status: 500, message: 'internal server error' },
    })

    renderAppAt('/owner')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Не удалось загрузить типы встреч. Попробуйте обновить страницу.',
    )

    await user.type(screen.getByLabelText('Название'), 'Знакомство')
    await user.type(screen.getByLabelText('Длительность, минут'), '30')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const list = await screen.findByRole('list', { name: 'Список типов встреч' })
    expect(within(list).getByText('Знакомство')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Owner upcoming bookings', () => {
  const bookingA: Booking = {
    id: 'bk-1',
    meetingTypeId: 'mt-1',
    meetingTypeName: 'Звонок с клиентом',
    // 10:00–10:30 in Europe/Moscow (UTC+3).
    start: '2026-01-15T07:00:00Z',
    end: '2026-01-15T07:30:00Z',
    guestName: 'Анна',
    guestContact: 'anna@example.com',
  }
  const bookingB: Booking = {
    id: 'bk-2',
    meetingTypeId: 'mt-2',
    meetingTypeName: 'Знакомство',
    // 09:00–10:00 in Europe/Moscow (UTC+3) the next day.
    start: '2026-01-16T06:00:00Z',
    end: '2026-01-16T07:00:00Z',
    guestName: 'Борис',
    guestContact: '+7 999 123-45-67',
  }

  it('shows upcoming bookings with type, Moscow date and time, and guest details', async () => {
    installFetchMock([], {}, [bookingB, bookingA])

    renderAppAt('/owner')

    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)

    expect(within(items[0]).getByText('Звонок с клиентом')).toBeInTheDocument()
    expect(within(items[0]).getByText(/15 января 2026/)).toBeInTheDocument()
    expect(within(items[0]).getByText(/10:00–10:30/)).toBeInTheDocument()
    expect(within(items[0]).getByText('Анна')).toBeInTheDocument()
    expect(within(items[0]).getByText('anna@example.com')).toBeInTheDocument()

    expect(within(items[1]).getByText('Знакомство')).toBeInTheDocument()
    expect(within(items[1]).getByText(/16 января 2026/)).toBeInTheDocument()
    expect(within(items[1]).getByText(/09:00–10:00/)).toBeInTheDocument()
    expect(within(items[1]).getByText('Борис')).toBeInTheDocument()
    expect(within(items[1]).getByText('+7 999 123-45-67')).toBeInTheDocument()
  })

  it('shows an empty state when there are no upcoming bookings', async () => {
    installFetchMock([], {}, [])

    renderAppAt('/owner')

    expect(await screen.findByText('Пока нет предстоящих встреч')).toBeInTheDocument()
  })

  it('shows a localized API error when upcoming bookings cannot be loaded', async () => {
    installFetchMock([], {}, { status: 500, message: 'internal server error' })

    renderAppAt('/owner')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Не удалось загрузить предстоящие встречи. Попробуйте обновить список.',
    )
  })

  it('refreshes upcoming bookings when the owner clicks the refresh button', async () => {
    const user = userEvent.setup()
    const mock = installFetchMock([], {}, [bookingA])

    renderAppAt('/owner')
    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    expect(within(list).getByText('Анна')).toBeInTheDocument()
    expect(within(list).queryByText('Борис')).not.toBeInTheDocument()

    mock.bookings.push(bookingB)
    await user.click(screen.getByRole('button', { name: 'Обновить' }))

    const refreshed = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    expect(await within(refreshed).findByText('Борис')).toBeInTheDocument()
    expect(within(refreshed).getByText('Анна')).toBeInTheDocument()
  })

  it('refreshes upcoming bookings automatically when the window regains focus', async () => {
    const mock = installFetchMock([], {}, [bookingA])

    renderAppAt('/owner')
    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    expect(within(list).getByText('Анна')).toBeInTheDocument()
    expect(within(list).queryByText('Борис')).not.toBeInTheDocument()

    mock.bookings.push(bookingB)
    fireEvent.focus(window)

    expect(await screen.findByText('Борис')).toBeInTheDocument()
    expect(screen.getByText('Анна')).toBeInTheDocument()
  })

  it('filters out bookings whose start time is in the past', async () => {
    const pastBooking: Booking = {
      id: 'bk-past',
      meetingTypeId: 'mt-1',
      meetingTypeName: 'Прошедшая встреча',
      // 08:00–08:30 in Europe/Moscow, before the fixed now (09:00 MSK).
      start: '2026-01-15T05:00:00Z',
      end: '2026-01-15T05:30:00Z',
      guestName: 'Прошлый гость',
      guestContact: 'past@example.com',
    }
    installFetchMock([], {}, [pastBooking, bookingA])

    renderAppAt('/owner')

    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(within(list).getByText('Анна')).toBeInTheDocument()
    expect(within(list).queryByText('Прошлый гость')).not.toBeInTheDocument()
  })

  it('hides a booking that becomes past after the list is refreshed', async () => {
    installFetchMock([], {}, [bookingA, bookingB])

    renderAppAt('/owner')
    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)

    // Advance past 10:00–10:30 MSK; the mock still returns both bookings.
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z'))
    fireEvent.focus(window)

    expect(await screen.findByText('Борис')).toBeInTheDocument()
    expect(screen.queryByText('Анна')).not.toBeInTheDocument()
  })

  it('shows a new guest booking in the owner list after returning from the guest tab', async () => {
    const user = userEvent.setup()
    const meetingType: MeetingType = {
      id: 'mt-1',
      title: 'Звонок с клиентом',
      description: 'Обсуждение проекта',
      durationMinutes: 30,
    }
    installFetchMock([meetingType], {
      'mt-1': [{ start: '2026-01-15T07:00:00Z', end: '2026-01-15T07:30:00Z' }],
    })

    renderAppAt('/owner')
    expect(await screen.findByText('Пока нет предстоящих встреч')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Календарь звонков' }))
    await user.click(screen.getByRole('link', { name: 'Записаться на звонок' }))
    await user.click(await screen.findByRole('button', { name: 'Звонок с клиентом' }))
    await user.click(await screen.findByRole('button', { name: '10:00–10:30' }))
    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.type(screen.getByLabelText('Контакт для связи'), 'anna@example.com')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))
    await screen.findByRole('status')

    await user.click(screen.getByRole('link', { name: 'Для владельца' }))

    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    const item = within(list).getByRole('listitem')
    expect(within(item).getByText('Звонок с клиентом')).toBeInTheDocument()
    expect(within(item).getByText(/10:00–10:30/)).toBeInTheDocument()
    expect(within(item).getByText('Анна')).toBeInTheDocument()
    expect(within(item).getByText('anna@example.com')).toBeInTheDocument()
  })
})

describe('Guest slot calendar', () => {
  const meetingType: MeetingType = {
    id: 'mt-1',
    title: 'Звонок с клиентом',
    description: 'Обсуждение проекта',
    durationMinutes: 30,
  }

  async function openGuest() {
    renderAppAt('/book')
    await screen.findAllByText('Звонок с клиентом')
    expect(await screen.findByRole('heading', { name: 'Выберите тип встречи' })).toBeInTheDocument()
  }

  it('shows the full rolling 14-day window with slots grouped by Moscow day', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installFetchMock([meetingType], {
      'mt-1': [
        // 10:00–10:30 and 10:30–11:00 in Europe/Moscow (UTC+3).
        { start: '2026-01-15T07:00:00Z', end: '2026-01-15T07:30:00Z' },
        { start: '2026-01-15T07:30:00Z', end: '2026-01-15T08:00:00Z' },
        // 09:00–09:30 in Europe/Moscow.
        { start: '2026-01-16T06:00:00Z', end: '2026-01-16T06:30:00Z' },
      ],
    })

    await openGuest()
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/slots'))).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Звонок с клиентом' }))

    expect(await screen.findByText('10:00–10:30')).toBeInTheDocument()
    expect(screen.getByText('10:30–11:00')).toBeInTheDocument()
    expect(screen.getByText('09:00–09:30')).toBeInTheDocument()
    expect(screen.getByText(/Europe\/Moscow/)).toBeInTheDocument()

    const calendar = screen.getByLabelText('Календарь свободных слотов')
    const days = Array.from(calendar.querySelectorAll('.slot-day'))
    expect(days).toHaveLength(14)

    const firstDay = days[0] as HTMLElement
    expect(within(firstDay).getByRole('heading', { name: /15 января/ })).toBeInTheDocument()
    expect(within(firstDay).getByRole('button', { name: '10:00–10:30' })).toBeInTheDocument()
    expect(within(firstDay).getByRole('button', { name: '10:30–11:00' })).toBeInTheDocument()

    const secondDay = days[1] as HTMLElement
    expect(within(secondDay).getByRole('heading', { name: /16 января/ })).toBeInTheDocument()
    expect(within(secondDay).getByRole('button', { name: '09:00–09:30' })).toBeInTheDocument()

    const emptyDay = days[2] as HTMLElement
    expect(within(emptyDay).getByRole('heading', { name: /17 января/ })).toBeInTheDocument()
    expect(within(emptyDay).getByText('Нет свободных слотов')).toBeInTheDocument()
    expect(within(emptyDay).queryByRole('button')).not.toBeInTheDocument()

    const lastDay = days[13] as HTMLElement
    expect(within(lastDay).getByRole('heading', { name: /28 января/ })).toBeInTheDocument()
    expect(within(lastDay).getByText('Нет свободных слотов')).toBeInTheDocument()
  })

  it('shows every day as unavailable when the selected meeting type has no available slots', async () => {
    const user = userEvent.setup()
    installFetchMock([meetingType], { 'mt-1': [] })

    await openGuest()
    await user.click(screen.getByRole('button', { name: 'Звонок с клиентом' }))

    const calendar = await screen.findByLabelText('Календарь свободных слотов')
    expect(calendar.querySelectorAll('.slot-day')).toHaveLength(14)
    expect(within(calendar).getAllByText('Нет свободных слотов')).toHaveLength(14)
    expect(within(calendar).queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows a localized API error when slots cannot be loaded', async () => {
    const user = userEvent.setup()
    installFetchMock([meetingType], {
      'mt-1': { status: 404, message: 'meeting type not found' },
    })

    await openGuest()
    await user.click(screen.getByRole('button', { name: 'Звонок с клиентом' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Тип встречи не найден')
  })

  const slots = [
    // 10:00–10:30 and 10:30–11:00 in Europe/Moscow (UTC+3).
    { start: '2026-01-15T07:00:00Z', end: '2026-01-15T07:30:00Z' },
    { start: '2026-01-15T07:30:00Z', end: '2026-01-15T08:00:00Z' },
  ]

  async function openGuestSlots(user: ReturnType<typeof userEvent.setup>) {
    const mock = installFetchMock([meetingType], { 'mt-1': slots })
    await openGuest()
    await user.click(await screen.findByRole('button', { name: 'Звонок с клиентом' }))
    await screen.findByRole('button', { name: '10:00–10:30' })
    return mock
  }

  it('books a free slot, shows confirmation and removes the slot from available ones', async () => {
    const user = userEvent.setup()
    const { bookings } = await openGuestSlots(user)

    await user.click(screen.getByRole('button', { name: '10:00–10:30' }))
    expect(await screen.findByRole('heading', { name: 'Запись на звонок' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.type(screen.getByLabelText('Контакт для связи'), 'anna@example.com')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))

    const confirmation = await screen.findByRole('status')
    expect(confirmation).toHaveTextContent('Вы записаны на звонок')
    expect(confirmation).toHaveTextContent('Звонок с клиентом')
    expect(confirmation).toHaveTextContent('10:00–10:30')

    expect(bookings).toHaveLength(1)
    expect(bookings[0]).toMatchObject({
      meetingTypeId: 'mt-1',
      start: '2026-01-15T07:00:00Z',
      guestName: 'Анна',
      guestContact: 'anna@example.com',
    })
    expect(screen.queryByRole('button', { name: '10:00–10:30' })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '10:30–11:00' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Ваше имя')).not.toBeInTheDocument()
  })

  it('shows a localized validation error and keeps form values when guest data is missing', async () => {
    const user = userEvent.setup()
    const { bookings } = await openGuestSlots(user)

    await user.click(screen.getByRole('button', { name: '10:00–10:30' }))
    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Укажите имя и контакт для связи')
    expect(bookings).toHaveLength(0)
    expect(screen.getByLabelText('Ваше имя')).toHaveValue('Анна')
    expect(screen.getByLabelText('Контакт для связи')).toHaveValue('')
  })

  it('shows a clear conflict error and refreshes slots when the slot was booked concurrently', async () => {
    const user = userEvent.setup()
    const { bookings } = await openGuestSlots(user)

    await user.click(screen.getByRole('button', { name: '10:00–10:30' }))
    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.type(screen.getByLabelText('Контакт для связи'), 'anna@example.com')

    // Another guest books the same slot after the calendar was loaded.
    const concurrent = await createBooking({
      body: {
        meetingTypeId: 'mt-1',
        start: '2026-01-15T07:00:00Z',
        guestName: 'Борис',
        guestContact: 'boris@example.com',
      },
    })
    expect(concurrent.response?.status).toBe(201)

    await user.click(screen.getByRole('button', { name: 'Записаться' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Это время уже занято')
    expect(bookings).toHaveLength(1)
    expect(screen.queryByRole('button', { name: '10:00–10:30' })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '10:30–11:00' })).toBeInTheDocument()
  })

  it('marks the selected slot with aria-pressed', async () => {
    const user = userEvent.setup()
    await openGuestSlots(user)

    const first = screen.getByRole('button', { name: '10:00–10:30' })
    const second = screen.getByRole('button', { name: '10:30–11:00' })
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(second).toHaveAttribute('aria-pressed', 'false')

    await user.click(first)
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(second).toHaveAttribute('aria-pressed', 'false')

    await user.click(second)
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(second).toHaveAttribute('aria-pressed', 'true')
  })

  it('lets the guest switch back to the owner screen', async () => {
    const user = userEvent.setup()
    installFetchMock()

    renderAppAt('/owner')
    await screen.findByText('Пока нет типов встреч')

    await user.click(screen.getByRole('link', { name: 'Календарь звонков' }))
    await user.click(screen.getByRole('link', { name: 'Записаться на звонок' }))
    expect(await screen.findByRole('heading', { name: 'Выберите тип встречи' })).toBeInTheDocument()
    expect(screen.getByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Для владельца' }))
    expect(await screen.findByRole('heading', { name: 'Типы встреч' })).toBeInTheDocument()
    expect(screen.getByLabelText('Название')).toBeInTheDocument()
  })
})

describe('Home page and routing', () => {
  it('shows the heading, short description, CTA and guest capabilities without calling the API', () => {
    const { fetchMock } = installFetchMock()

    renderAppAt('/')

    expect(screen.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeInTheDocument()
    expect(
      screen.getByText('Запишитесь на звонок в удобное время, без регистрации'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Как это работает' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Условия записи' })).not.toBeInTheDocument()

    const brand = screen.getByRole('link', { name: 'Календарь звонков' })
    expect(brand).toHaveAttribute('href', '/')
    expect(brand.querySelector('svg[data-icon="calendar"]')).toBeInTheDocument()
    const ownerLink = screen.getByRole('link', { name: 'Для владельца' })
    expect(ownerLink).toHaveAttribute('href', '/owner')
    expect(ownerLink.querySelector('svg[data-icon="lock"]')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Записаться' })).not.toBeInTheDocument()

    const cta = screen.getByRole('link', { name: 'Записаться на звонок' })
    expect(cta).toHaveAttribute('href', '/book')

    expect(screen.getByRole('heading', { name: 'Возможности' })).toBeInTheDocument()
    const capabilities = screen.getByRole('list')
    const capabilityItems = within(capabilities).getAllByRole('listitem')
    expect(capabilityItems).toHaveLength(3)
    for (const item of capabilityItems) {
      expect(item.querySelector('svg')).toBeInTheDocument()
      expect(item.querySelector('[data-slot="card"]')).toBeInTheDocument()
    }
    expect(screen.getByRole('heading', { name: 'Без регистрации' })).toBeInTheDocument()
    expect(
      screen.getByText('Запишитесь на звонок, указав только имя и контакт.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Выбор типа встречи' })).toBeInTheDocument()
    expect(
      screen.getByText('Выберите подходящий тип встречи и удобную длительность звонка.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Календарь на 14 дней' })).toBeInTheDocument()
    expect(
      screen.getByText('Свободные слоты в рабочие часы 09:00–18:00 (МСК) с шагом 30 минут.'),
    ).toBeInTheDocument()

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('leads from home to the booking page via the CTA link', async () => {
    const user = userEvent.setup()
    installFetchMock()

    renderAppAt('/')
    await user.click(screen.getByRole('link', { name: 'Записаться на звонок' }))

    expect(window.location.pathname).toBe('/book')
    expect(
      await screen.findByRole('heading', { name: 'Выберите тип встречи' }),
    ).toBeInTheDocument()
  })

  it('opens the owner screen from the header link', async () => {
    const user = userEvent.setup()
    installFetchMock()

    renderAppAt('/')
    await user.click(screen.getByRole('link', { name: 'Для владельца' }))

    expect(window.location.pathname).toBe('/owner')
    expect(await screen.findByRole('heading', { name: 'Типы встреч' })).toBeInTheDocument()
  })

  it('returns home via the brand link from the booking page', async () => {
    const user = userEvent.setup()
    installFetchMock()

    renderAppAt('/book')
    await screen.findByText('Пока нет типов встреч')
    await user.click(screen.getByRole('link', { name: 'Календарь звонков' }))

    expect(window.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeInTheDocument()
  })

  it('moves back to the previous screen on browser history navigation', async () => {
    const user = userEvent.setup()
    installFetchMock()

    renderAppAt('/')
    await user.click(screen.getByRole('link', { name: 'Записаться на звонок' }))
    expect(window.location.pathname).toBe('/book')

    window.history.replaceState(null, '', '/')
    window.dispatchEvent(new PopStateEvent('popstate'))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Календарь звонков' }),
    ).toBeInTheDocument()
  })

  it('falls back to home for an unknown path', () => {
    installFetchMock()

    renderAppAt('/unknown')

    expect(window.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeInTheDocument()
  })

  it('keeps the same header without a booking link on every route', () => {
    installFetchMock()

    for (const path of ['/', '/book', '/owner']) {
      const view = renderAppAt(path)
      expect(screen.queryByRole('link', { name: 'Записаться' })).not.toBeInTheDocument()
      expect(
        screen
          .getByRole('link', { name: 'Календарь звонков' })
          .querySelector('svg[data-icon="calendar"]'),
      ).toBeInTheDocument()
      expect(
        screen
          .getByRole('link', { name: 'Для владельца' })
          .querySelector('svg[data-icon="lock"]'),
      ).toBeInTheDocument()
      view.unmount()
    }
  })
})
