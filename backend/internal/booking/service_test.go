package booking

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func newTestService(t *testing.T, now time.Time) (*Service, *time.Location) {
	t.Helper()
	loc, err := time.LoadLocation(Timezone)
	if err != nil {
		t.Fatalf("load location: %v", err)
	}
	svc, err := NewService(func() time.Time { return now })
	if err != nil {
		t.Fatalf("new service: %v", err)
	}
	return svc, loc
}

func at(loc *time.Location, year int, month time.Month, day, hour, minute int) time.Time {
	return time.Date(year, month, day, hour, minute, 0, 0, loc)
}

func TestCreateMeetingType(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 10, 0))

	mt, err := svc.CreateMeetingType("  Звонок с клиентом ", " Обсуждение ", 30)
	if err != nil {
		t.Fatalf("create meeting type: %v", err)
	}
	if mt.ID == "" || mt.Title != "Звонок с клиентом" || mt.Description != "Обсуждение" || mt.DurationMinutes != 30 {
		t.Fatalf("unexpected meeting type: %+v", mt)
	}
	if got := svc.ListMeetingTypes(); len(got) != 1 || got[0] != mt {
		t.Fatalf("unexpected meeting types: %+v", got)
	}
	if _, err := svc.CreateMeetingType("", "", 30); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected invalid input for empty title, got %v", err)
	}
	if _, err := svc.CreateMeetingType("Курс", "", 0); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected invalid input for zero duration, got %v", err)
	}
}

func TestAvailableSlotsWindowAndWorkingHours(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 10, 0))
	mt, err := svc.CreateMeetingType("Звонок", "", 30)
	if err != nil {
		t.Fatalf("create meeting type: %v", err)
	}

	slots, err := svc.AvailableSlots(mt.ID)
	if err != nil {
		t.Fatalf("available slots: %v", err)
	}
	if len(slots) == 0 {
		t.Fatal("expected slots")
	}
	if !slots[0].Start.Equal(at(loc, 2026, 1, 15, 10, 0)) {
		t.Fatalf("first slot = %s, want 2026-01-15 10:00", slots[0].Start)
	}
	last := slots[len(slots)-1]
	if !last.Start.Equal(at(loc, 2026, 1, 28, 17, 30)) {
		t.Fatalf("last slot = %s, want 2026-01-28 17:30", last.Start)
	}
	if !last.End.Equal(at(loc, 2026, 1, 28, 18, 0)) {
		t.Fatalf("last slot end = %s, want 2026-01-28 18:00", last.End)
	}
	for _, s := range slots {
		if s.Start.Before(at(loc, 2026, 1, 15, 10, 0)) {
			t.Fatalf("slot in the past: %s", s.Start)
		}
		if s.Start.Hour() < WorkdayStartHour || s.End.After(at(loc, s.End.Year(), s.End.Month(), s.End.Day(), WorkdayEndHour, 0)) {
			t.Fatalf("slot outside working hours: %s-%s", s.Start, s.End)
		}
		if s.End.Sub(s.Start) != 30*time.Minute {
			t.Fatalf("slot duration = %s, want 30m", s.End.Sub(s.Start))
		}
	}
}

func TestSlotsRespectMeetingTypeDuration(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 9, 0))
	mt, _ := svc.CreateMeetingType("Час", "", 60)

	slots, err := svc.AvailableSlots(mt.ID)
	if err != nil {
		t.Fatalf("available slots: %v", err)
	}
	last := slots[len(slots)-1]
	if !last.Start.Equal(at(loc, 2026, 1, 28, 17, 0)) || !last.End.Equal(at(loc, 2026, 1, 28, 18, 0)) {
		t.Fatalf("unexpected last 60m slot: %s-%s", last.Start, last.End)
	}
}

func TestBookAndOverlapRules(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 9, 0))
	thirty, _ := svc.CreateMeetingType("30 минут", "", 30)
	hour, _ := svc.CreateMeetingType("60 минут", "", 60)

	booking, err := svc.Book(thirty.ID, at(loc, 2026, 1, 15, 10, 0), "Анна", "anna@example.com")
	if err != nil {
		t.Fatalf("book: %v", err)
	}
	if !booking.Start.Equal(at(loc, 2026, 1, 15, 10, 0)) || !booking.End.Equal(at(loc, 2026, 1, 15, 10, 30)) {
		t.Fatalf("unexpected booking interval: %s-%s", booking.Start, booking.End)
	}

	for _, start := range []time.Time{
		at(loc, 2026, 1, 15, 10, 0),
		at(loc, 2026, 1, 15, 9, 30),
		at(loc, 2026, 1, 15, 10, 0),
	} {
		if _, err := svc.Book(hour.ID, start, "Борис", "boris@example.com"); !errors.Is(err, ErrSlotUnavailable) {
			t.Fatalf("overlapping booking at %s: got %v, want ErrSlotUnavailable", start, err)
		}
	}

	adjacent, err := svc.Book(hour.ID, at(loc, 2026, 1, 15, 10, 30), "Вера", "vera@example.com")
	if err != nil {
		t.Fatalf("adjacent booking should be allowed: %v", err)
	}
	if !adjacent.Start.Equal(at(loc, 2026, 1, 15, 10, 30)) || !adjacent.End.Equal(at(loc, 2026, 1, 15, 11, 30)) {
		t.Fatalf("unexpected adjacent booking: %s-%s", adjacent.Start, adjacent.End)
	}

	thirtySlots, _ := svc.AvailableSlots(thirty.ID)
	for _, s := range thirtySlots {
		if !s.Start.Equal(at(loc, 2026, 1, 15, 10, 0)) && !s.Start.Equal(at(loc, 2026, 1, 15, 10, 30)) {
			continue
		}
		t.Fatalf("occupied slot %s is still available", s.Start)
	}
	hourSlots, _ := svc.AvailableSlots(hour.ID)
	for _, s := range hourSlots {
		if s.Start.Equal(at(loc, 2026, 1, 15, 10, 0)) || s.Start.Equal(at(loc, 2026, 1, 15, 10, 30)) {
			t.Fatalf("overlapping slot %s is still available", s.Start)
		}
	}
}

func TestBookRejectsOutsideWindowAndOffGrid(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 10, 0))
	mt, _ := svc.CreateMeetingType("30 минут", "", 30)

	cases := []time.Time{
		at(loc, 2026, 1, 15, 9, 0),   // in the past
		at(loc, 2026, 1, 15, 10, 15), // off the 30-minute grid
		at(loc, 2026, 1, 15, 17, 45), // ends after working hours
		at(loc, 2026, 1, 29, 10, 0),  // outside the 14-day window
	}
	for _, start := range cases {
		if _, err := svc.Book(mt.ID, start, "Гость", "guest@example.com"); !errors.Is(err, ErrSlotUnavailable) {
			t.Fatalf("book at %s: got %v, want ErrSlotUnavailable", start, err)
		}
	}
	if _, err := svc.Book("missing", at(loc, 2026, 1, 15, 10, 0), "Гость", "guest@example.com"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown meeting type: got %v, want ErrNotFound", err)
	}
}

func TestBookingWindowRollsForward(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	current := at(loc, 2026, 1, 15, 10, 0)
	svc, _ := newTestService(t, current)
	mt, _ := svc.CreateMeetingType("Звонок", "", 30)

	svc.now = func() time.Time { return at(loc, 2026, 1, 16, 0, 0) }
	if _, err := svc.Book(mt.ID, at(loc, 2026, 1, 29, 10, 0), "Гость", "guest@example.com"); err != nil {
		t.Fatalf("booking on the new last day should be allowed: %v", err)
	}
	if _, err := svc.Book(mt.ID, at(loc, 2026, 1, 15, 10, 0), "Гость", "guest@example.com"); !errors.Is(err, ErrSlotUnavailable) {
		t.Fatalf("booking on the past day: got %v, want ErrSlotUnavailable", err)
	}
}

func TestListUpcomingBookings(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 9, 0))
	first, _ := svc.CreateMeetingType("Первый", "", 30)
	second, _ := svc.CreateMeetingType("Второй", "", 60)

	if _, err := svc.Book(second.ID, at(loc, 2026, 1, 15, 12, 0), "Вера", "vera@example.com"); err != nil {
		t.Fatalf("book second: %v", err)
	}
	if _, err := svc.Book(first.ID, at(loc, 2026, 1, 15, 10, 0), "Анна", "anna@example.com"); err != nil {
		t.Fatalf("book first: %v", err)
	}

	svc.now = func() time.Time { return at(loc, 2026, 1, 15, 11, 0) }
	got := svc.ListUpcomingBookings()
	if len(got) != 1 {
		t.Fatalf("upcoming bookings = %d, want 1: %+v", len(got), got)
	}
	if got[0].GuestName != "Вера" || got[0].MeetingTypeName != "Второй" {
		t.Fatalf("unexpected upcoming booking: %+v", got[0])
	}
}

func TestConcurrentBookingSingleWinner(t *testing.T) {
	loc, _ := time.LoadLocation(Timezone)
	svc, _ := newTestService(t, at(loc, 2026, 1, 15, 9, 0))
	mt, _ := svc.CreateMeetingType("Звонок", "", 30)
	start := at(loc, 2026, 1, 15, 10, 0)

	const workers = 50
	var successes int32
	var unavailable int32
	var wg sync.WaitGroup
	startCh := make(chan struct{})

	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-startCh
			_, err := svc.Book(mt.ID, start, "Гость", "guest@example.com")
			switch {
			case err == nil:
				atomic.AddInt32(&successes, 1)
			case errors.Is(err, ErrSlotUnavailable):
				atomic.AddInt32(&unavailable, 1)
			}
		}()
	}
	close(startCh)
	wg.Wait()

	if successes != 1 {
		t.Fatalf("successful bookings = %d, want 1", successes)
	}
	if unavailable != workers-1 {
		t.Fatalf("unavailable responses = %d, want %d", unavailable, workers-1)
	}
	if got := len(svc.ListUpcomingBookings()); got != 1 {
		t.Fatalf("stored bookings = %d, want 1", got)
	}
}
