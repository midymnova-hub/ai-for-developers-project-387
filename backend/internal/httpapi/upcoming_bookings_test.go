package httpapi

import (
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestListBookingsReturnsEmptyArray(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodGet, "/api/bookings", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != "[]" {
		t.Fatalf("body = %s, want []", got)
	}
}

func TestListBookingsReturnsUpcomingBookingsSortedByStart(t *testing.T) {
	now := time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC)
	handler := newRouterWithClock(t, &now)
	thirty := createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок с клиентом","durationMinutes":30}`)
	hour := createMeetingTypeViaHTTP(t, handler, `{"title":"Знакомство","durationMinutes":60}`)

	later := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+hour.ID+`","start":"2026-01-15T11:30:00Z","guestName":"Вера","guestContact":"vera@example.com"}`)
	if later.Code != http.StatusCreated {
		t.Fatalf("later booking status = %d, want %d; body = %s", later.Code, http.StatusCreated, later.Body)
	}
	earlier := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+thirty.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`)
	if earlier.Code != http.StatusCreated {
		t.Fatalf("earlier booking status = %d, want %d; body = %s", earlier.Code, http.StatusCreated, earlier.Body)
	}

	got := listBookingsViaHTTP(t, handler)
	if len(got) != 2 {
		t.Fatalf("bookings = %d, want 2: %+v", len(got), got)
	}
	want := []bookingResponse{
		{
			ID:              got[0].ID,
			MeetingTypeID:   thirty.ID,
			MeetingTypeName: "Звонок с клиентом",
			Start:           "2026-01-15T10:00:00Z",
			End:             "2026-01-15T10:30:00Z",
			GuestName:       "Анна",
			GuestContact:    "anna@example.com",
		},
		{
			ID:              got[1].ID,
			MeetingTypeID:   hour.ID,
			MeetingTypeName: "Знакомство",
			Start:           "2026-01-15T11:30:00Z",
			End:             "2026-01-15T12:30:00Z",
			GuestName:       "Вера",
			GuestContact:    "vera@example.com",
		},
	}
	if got[0].ID == "" || got[1].ID == "" || got[0].ID == got[1].ID {
		t.Fatalf("expected distinct non-empty booking ids, got %+v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("booking[%d] = %+v, want %+v", i, got[i], want[i])
		}
	}
}

func TestListBookingsExcludesPastBookings(t *testing.T) {
	now := time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC)
	handler := newRouterWithClock(t, &now)
	mt := createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок","durationMinutes":30}`)

	for _, start := range []string{"2026-01-15T10:00:00Z", "2026-01-15T12:00:00Z"} {
		rec := doRequest(t, handler, http.MethodPost, "/api/bookings",
			`{"meetingTypeId":"`+mt.ID+`","start":"`+start+`","guestName":"Гость","guestContact":"guest@example.com"}`)
		if rec.Code != http.StatusCreated {
			t.Fatalf("booking at %s status = %d, want %d; body = %s", start, rec.Code, http.StatusCreated, rec.Body)
		}
	}

	// Advance the clock past the first booking (10:00–10:30 UTC), keeping the 12:00 UTC one upcoming.
	now = time.Date(2026, 1, 15, 10, 30, 0, 0, time.UTC)

	got := listBookingsViaHTTP(t, handler)
	if len(got) != 1 {
		t.Fatalf("bookings = %d, want 1: %+v", len(got), got)
	}
	if got[0].Start != "2026-01-15T12:00:00Z" || got[0].End != "2026-01-15T12:30:00Z" {
		t.Fatalf("unexpected upcoming booking: %+v", got[0])
	}
}
