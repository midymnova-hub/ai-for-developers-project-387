import { useEffect, useState, type FormEvent } from 'react'
import { apiErrorMessage } from './errors'
import {
  createMeetingType,
  listBookings,
  listMeetingTypes,
} from './sdk'
import { filterUpcomingBookings, formatMoscowDateTimeRange } from './slots'
import { useApiResource } from './useApiResource'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader } from './components/ui/card'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'

type FormState = {
  title: string
  description: string
  durationMinutes: string
}

const EMPTY_FORM: FormState = {
  title: '',
  description: '',
  durationMinutes: '',
}

const BOOKINGS_REFRESH_INTERVAL_MS = 30_000

function OwnerScreen() {
  const {
    data: meetingTypesData,
    loading,
    error: loadError,
    setData: setMeetingTypes,
    clearError: clearLoadError,
  } = useApiResource(listMeetingTypes, 'meeting-types', {
    fallbackMessage: 'Не удалось загрузить типы встреч. Попробуйте обновить страницу.',
  })
  const meetingTypes = meetingTypesData ?? []

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const {
    data: bookingsData,
    loading: bookingsLoading,
    error: bookingsError,
    reload: reloadBookings,
  } = useApiResource(listBookings, 'upcoming-bookings', {
    fallbackMessage:
      'Не удалось загрузить предстоящие встречи. Попробуйте обновить список.',
  })
  const bookings = bookingsData ?? []

  useEffect(() => {
    function handleFocus() {
      reloadBookings()
    }
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        reloadBookings()
      }
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    const intervalId = window.setInterval(reloadBookings, BOOKINGS_REFRESH_INTERVAL_MS)
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.clearInterval(intervalId)
    }
  }, [reloadBookings])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError(null)

    const { data, error } = await createMeetingType({
      body: {
        title: form.title,
        description: form.description,
        durationMinutes: Number(form.durationMinutes),
      },
    })

    setSubmitting(false)

    if (error !== undefined || data === undefined) {
      setSubmitError(
        apiErrorMessage(error, 'Не удалось создать тип встречи. Попробуйте ещё раз.'),
      )
      return
    }

    setMeetingTypes((previous) => [...(previous ?? []), data])
    clearLoadError()
    setForm(EMPTY_FORM)
  }

  const upcomingBookings = filterUpcomingBookings(bookings)

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="create-meeting-type-heading">
        <Card>
          <CardHeader>
            <h2 id="create-meeting-type-heading" className="text-xl font-semibold">
              Новый тип встречи
            </h2>
          </CardHeader>
          <CardContent>
            <form className="meeting-type-form flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
              <div className="field flex flex-col gap-1.5">
                <label htmlFor="meeting-title" className="text-sm font-medium">
                  Название
                </label>
                <Input
                  id="meeting-title"
                  name="title"
                  type="text"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                />
              </div>
              <div className="field flex flex-col gap-1.5">
                <label htmlFor="meeting-description" className="text-sm font-medium">
                  Описание
                </label>
                <Textarea
                  id="meeting-description"
                  name="description"
                  rows={3}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </div>
              <div className="field flex flex-col gap-1.5">
                <label htmlFor="meeting-duration" className="text-sm font-medium">
                  Длительность, минут
                </label>
                <Input
                  id="meeting-duration"
                  name="durationMinutes"
                  type="number"
                  value={form.durationMinutes}
                  onChange={(event) =>
                    setForm({ ...form, durationMinutes: event.target.value })
                  }
                />
              </div>
              {submitError !== null && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {submitError}
                </p>
              )}
              <Button type="submit" className="self-start" disabled={submitting}>
                {submitting ? 'Создаём…' : 'Создать тип встречи'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="meeting-types-heading">
        <Card>
          <CardHeader>
            <h2 id="meeting-types-heading" className="text-xl font-semibold">
              Типы встреч
            </h2>
          </CardHeader>
          <CardContent>
            {loading && meetingTypesData === undefined ? (
              <p className="text-sm text-muted-foreground">Загрузка…</p>
            ) : loadError !== null ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {loadError}
              </p>
            ) : meetingTypes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Пока нет типов встреч</p>
            ) : (
              <ul className="meeting-types grid gap-3" aria-label="Список типов встреч">
                {meetingTypes.map((meetingType) => (
                  <li
                    key={meetingType.id}
                    className="meeting-type-card rounded-lg border border-[#E2E8F0] bg-muted/30 p-4"
                  >
                    <h3 className="text-base font-semibold">{meetingType.title}</h3>
                    {meetingType.description !== '' && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {meetingType.description}
                      </p>
                    )}
                    <p className="meeting-type-duration mt-1 text-xs font-medium text-muted-foreground">
                      {meetingType.durationMinutes} минут
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="upcoming-bookings-heading">
        <Card>
          <CardHeader>
            <div className="panel-header flex flex-wrap items-center justify-between gap-3">
              <h2 id="upcoming-bookings-heading" className="text-xl font-semibold">
                Предстоящие встречи
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="refresh-button"
                disabled={bookingsLoading}
                onClick={reloadBookings}
              >
                Обновить
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {bookingsLoading && bookingsData === undefined ? (
              <p className="text-sm text-muted-foreground">Загрузка…</p>
            ) : bookingsError !== null ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {bookingsError}
              </p>
            ) : upcomingBookings.length === 0 ? (
              <p className="text-sm text-muted-foreground">Пока нет предстоящих встреч</p>
            ) : (
              <ul className="bookings grid gap-3" aria-label="Список предстоящих встреч">
                {upcomingBookings.map((booking) => (
                  <li
                    key={booking.id}
                    className="booking-card rounded-lg border border-[#E2E8F0] bg-muted/30 p-4"
                  >
                    <h3 className="text-base font-semibold">{booking.meetingTypeName}</h3>
                    <p className="booking-time mt-1 font-mono text-sm tabular-nums text-muted-foreground">
                      <time dateTime={booking.start}>
                        {formatMoscowDateTimeRange(booking.start, booking.end)}
                      </time>
                    </p>
                    <p className="booking-guest mt-1 text-sm">{booking.guestName}</p>
                    <p className="booking-contact mt-1 text-xs text-muted-foreground">
                      {booking.guestContact}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}

export default OwnerScreen
