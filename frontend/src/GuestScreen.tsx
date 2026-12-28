import { useState, type FormEvent } from 'react'
import { apiErrorMessage } from './errors'
import {
  createBooking,
  listMeetingTypes,
  listSlots,
  type Booking,
  type Slot,
} from './sdk'
import { buildSlotCalendar, formatMoscowTimeRange } from './slots'
import { useApiResource } from './useApiResource'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader } from './components/ui/card'
import { Input } from './components/ui/input'

const CONFLICT_MESSAGE = 'Это время уже занято. Пожалуйста, выберите другой слот.'

function GuestScreen() {
  const {
    data: meetingTypesData,
    loading: typesLoading,
    error: typesError,
  } = useApiResource(listMeetingTypes, 'meeting-types', {
    fallbackMessage: 'Не удалось загрузить типы встреч. Попробуйте обновить страницу.',
  })
  const meetingTypes = meetingTypesData ?? []

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const activeId = selectedId ?? ''
  const {
    data: slotsData,
    loading: slotsLoading,
    error: slotsError,
    reload: reloadSlots,
  } = useApiResource(() => listSlots({ path: { id: activeId } }), activeId, {
    enabled: selectedId !== null,
    clearDataOnLoad: true,
    fallbackMessage: 'Не удалось загрузить свободные слоты. Попробуйте ещё раз.',
  })
  const slots = slotsData ?? []

  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [guestName, setGuestName] = useState('')
  const [guestContact, setGuestContact] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Booking | null>(null)

  const selectedMeetingType = meetingTypes.find((meetingType) => meetingType.id === selectedId) ?? null
  const slotDays = buildSlotCalendar(slots)

  function selectMeetingType(id: string) {
    setSelectedId(id)
    setSelectedSlot(null)
    setBookingError(null)
    setConfirmation(null)
  }

  function selectSlot(slot: Slot) {
    setSelectedSlot(slot)
    setBookingError(null)
    setConfirmation(null)
  }

  async function handleBookingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (selectedMeetingType === null || selectedSlot === null || submitting) {
      return
    }
    setSubmitting(true)
    setBookingError(null)
    setConfirmation(null)

    const { data, error, response } = await createBooking({
      body: {
        meetingTypeId: selectedMeetingType.id,
        start: selectedSlot.start,
        guestName,
        guestContact,
      },
    })

    setSubmitting(false)

    if (error !== undefined || data === undefined) {
      if (response?.status === 409) {
        setBookingError(CONFLICT_MESSAGE)
        setSelectedSlot(null)
        reloadSlots()
        return
      }
      setBookingError(apiErrorMessage(error, 'Не удалось записаться. Попробуйте ещё раз.'))
      return
    }

    setConfirmation(data)
    setSelectedSlot(null)
    setGuestName('')
    setGuestContact('')
    reloadSlots()
  }

  return (
    <>
      <section aria-labelledby="guest-meeting-types-heading">
        <Card>
          <CardHeader>
            <h2 id="guest-meeting-types-heading" className="text-xl font-semibold">
              Выберите тип встречи
            </h2>
          </CardHeader>
          <CardContent>
            {typesLoading ? (
              <p className="text-sm text-muted-foreground">Загрузка…</p>
            ) : typesError !== null ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {typesError}
              </p>
            ) : meetingTypes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Пока нет типов встреч</p>
            ) : (
              <ul className="meeting-types grid gap-3" aria-label="Доступные типы встреч">
                {meetingTypes.map((meetingType) => (
                  <li key={meetingType.id}>
                    <Button
                      type="button"
                      variant="outline"
                      className="meeting-type-option h-auto w-full flex-col items-start gap-1.5 p-4 text-left whitespace-normal"
                      aria-label={meetingType.title}
                      aria-pressed={selectedId === meetingType.id}
                      onClick={() => selectMeetingType(meetingType.id)}
                    >
                      <span className="meeting-type-option-title text-base font-semibold">
                        {meetingType.title}
                      </span>
                      {meetingType.description !== '' && (
                        <span className="meeting-type-option-description text-sm font-normal">
                          {meetingType.description}
                        </span>
                      )}
                      <span className="meeting-type-duration text-xs font-medium text-muted-foreground">
                        {meetingType.durationMinutes} минут
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {selectedMeetingType !== null && (
        <section aria-labelledby="guest-slots-heading" className="mt-6">
          <Card>
            <CardHeader>
              <h2 id="guest-slots-heading" className="text-xl font-semibold">
                Свободное время
              </h2>
              <p className="guest-timezone text-sm text-muted-foreground">
                Время указано в часовом поясе Europe/Moscow (МСК).
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {confirmation !== null && (
                <p
                  role="status"
                  className="rounded-md border border-[#2563EB]/30 bg-[#2563EB]/5 px-4 py-3 text-sm"
                >
                  Вы записаны на звонок «{confirmation.meetingTypeName}» на{' '}
                  {formatMoscowTimeRange(confirmation.start, confirmation.end)} (МСК).
                </p>
              )}
              {bookingError !== null && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {bookingError}
                </p>
              )}
              {selectedSlot !== null && (
                <section
                  className="booking-panel flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-muted/30 p-4"
                  aria-labelledby="booking-form-heading"
                >
                  <h3 id="booking-form-heading" className="text-base font-semibold">
                    Запись на звонок
                  </h3>
                  <p className="booking-summary text-sm text-muted-foreground">
                    {selectedMeetingType.title}:{' '}
                    {formatMoscowTimeRange(selectedSlot.start, selectedSlot.end)} (МСК)
                  </p>
                  <form className="booking-form flex flex-col gap-4" onSubmit={handleBookingSubmit} noValidate>
                    <div className="field flex flex-col gap-1.5">
                      <label htmlFor="guest-name" className="text-sm font-medium">
                        Ваше имя
                      </label>
                      <Input
                        id="guest-name"
                        name="guestName"
                        type="text"
                        value={guestName}
                        onChange={(event) => setGuestName(event.target.value)}
                      />
                    </div>
                    <div className="field flex flex-col gap-1.5">
                      <label htmlFor="guest-contact" className="text-sm font-medium">
                        Контакт для связи
                      </label>
                      <Input
                        id="guest-contact"
                        name="guestContact"
                        type="text"
                        placeholder="email или телефон"
                        value={guestContact}
                        onChange={(event) => setGuestContact(event.target.value)}
                      />
                    </div>
                    <Button type="submit" className="self-start" disabled={submitting}>
                      {submitting ? 'Записываем…' : 'Записаться'}
                    </Button>
                  </form>
                </section>
              )}
              {slotsLoading ? (
                <p className="text-sm text-muted-foreground">Загрузка…</p>
              ) : slotsError !== null ? (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {slotsError}
                </p>
              ) : (
                <div
                  className="slot-calendar flex flex-col gap-5"
                  aria-label="Календарь свободных слотов"
                >
                  {slotDays.map((day) => (
                    <section key={day.key} className="slot-day">
                      <h3 className="mb-2 text-base font-semibold">{day.label}</h3>
                      {day.slots.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Нет свободных слотов</p>
                      ) : (
                        <ul className="slot-list flex flex-wrap gap-2" aria-label={`Слоты на ${day.label}`}>
                          {day.slots.map((slot) => (
                            <li key={slot.start} className="slot-item">
                              <Button
                                type="button"
                                variant={selectedSlot?.start === slot.start ? 'default' : 'outline'}
                                size="sm"
                                className="slot-option font-mono tabular-nums"
                                aria-pressed={selectedSlot?.start === slot.start}
                                onClick={() => selectSlot(slot)}
                              >
                                <time dateTime={slot.start}>
                                  {formatMoscowTimeRange(slot.start, slot.end)}
                                </time>
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </>
  )
}

export default GuestScreen
