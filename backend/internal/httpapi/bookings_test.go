package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

func TestCreateBookingReturnsCreatedAndHidesSlot(t *testing.T) {
	handler := newTestRouter(t)
	mt := createMeetingTypeViaHTTP(t, handler,
		`{"title":"Звонок с клиентом","description":"Обсуждение проекта","durationMinutes":30}`)

	rec := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+mt.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusCreated, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}

	var got map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if got["id"] == "" || got["id"] == nil {
		t.Fatalf("missing id in response: %v", got)
	}
	if got["meetingTypeId"] != mt.ID || got["meetingTypeName"] != "Звонок с клиентом" {
		t.Fatalf("unexpected meeting type fields: %v", got)
	}
	if got["start"] != "2026-01-15T10:00:00Z" || got["end"] != "2026-01-15T10:30:00Z" {
		t.Fatalf("unexpected interval: %v", got)
	}
	if got["guestName"] != "Анна" || got["guestContact"] != "anna@example.com" {
		t.Fatalf("unexpected guest fields: %v", got)
	}
	if len(got) != 7 {
		t.Fatalf("booking response should contain 7 fields, got %v", got)
	}

	starts := listSlotStarts(t, handler, mt.ID)
	for _, start := range starts {
		if start == "2026-01-15T10:00:00Z" {
			t.Fatalf("booked slot %s is still returned as available", start)
		}
	}
	if len(starts) == 0 || starts[0] != "2026-01-15T10:30:00Z" {
		t.Fatalf("first available slot = %v, want 2026-01-15T10:30:00Z", starts)
	}
}

func TestCreateBookingRejectsInvalidInput(t *testing.T) {
	cases := []struct {
		name        string
		body        string
		wantMessage string
	}{
		{
			name:        "missing guest name",
			body:        `{"meetingTypeId":"mt-1","start":"2026-01-15T10:00:00Z","guestContact":"anna@example.com"}`,
			wantMessage: "guest name and contact are required",
		},
		{
			name:        "blank guest name",
			body:        `{"meetingTypeId":"mt-1","start":"2026-01-15T10:00:00Z","guestName":"   ","guestContact":"anna@example.com"}`,
			wantMessage: "guest name and contact are required",
		},
		{
			name:        "missing guest contact",
			body:        `{"meetingTypeId":"mt-1","start":"2026-01-15T10:00:00Z","guestName":"Анна"}`,
			wantMessage: "guest name and contact are required",
		},
		{
			name:        "blank guest contact",
			body:        `{"meetingTypeId":"mt-1","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"  "}`,
			wantMessage: "guest name and contact are required",
		},
		{
			name:        "malformed json",
			body:        `{"meetingTypeId":`,
			wantMessage: "invalid request body",
		},
		{
			name:        "empty body",
			body:        ``,
			wantMessage: "invalid request body",
		},
		{
			name:        "wrong start type",
			body:        `{"meetingTypeId":"mt-1","start":123,"guestName":"Анна","guestContact":"anna@example.com"}`,
			wantMessage: "invalid request body",
		},
		{
			name:        "invalid start format",
			body:        `{"meetingTypeId":"mt-1","start":"not-a-date","guestName":"Анна","guestContact":"anna@example.com"}`,
			wantMessage: "invalid start time",
		},
		{
			name:        "empty start",
			body:        `{"meetingTypeId":"mt-1","start":"","guestName":"Анна","guestContact":"anna@example.com"}`,
			wantMessage: "invalid start time",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			handler := newTestRouter(t)
			mt := createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок","durationMinutes":30}`)

			body := strings.ReplaceAll(tc.body, "mt-1", mt.ID)
			rec := doRequest(t, handler, http.MethodPost, "/api/bookings", body)

			if message := assertSingleMessageError(t, rec, http.StatusBadRequest); message != tc.wantMessage {
				t.Fatalf("message = %q, want %q", message, tc.wantMessage)
			}

			starts := listSlotStarts(t, handler, mt.ID)
			if starts[0] != "2026-01-15T10:00:00Z" {
				t.Fatalf("invalid booking changed availability: %v", starts)
			}
		})
	}
}

func TestCreateBookingUnknownMeetingTypeReturnsNotFound(t *testing.T) {
	handler := newTestRouter(t)
	createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок","durationMinutes":30}`)

	rec := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"missing","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`)

	assertSingleMessageError(t, rec, http.StatusNotFound)
}

func TestCreateBookingRejectsDoubleBooking(t *testing.T) {
	handler := newTestRouter(t)
	mt := createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок","durationMinutes":30}`)
	body := `{"meetingTypeId":"` + mt.ID + `","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`

	first := doRequest(t, handler, http.MethodPost, "/api/bookings", body)
	if first.Code != http.StatusCreated {
		t.Fatalf("first booking status = %d, want %d; body = %s", first.Code, http.StatusCreated, first.Body)
	}

	second := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+mt.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Борис","guestContact":"boris@example.com"}`)
	assertSingleMessageError(t, second, http.StatusConflict)
}

func TestCreateBookingRejectsOverlapWithAnotherMeetingType(t *testing.T) {
	handler := newTestRouter(t)
	thirty := createMeetingTypeViaHTTP(t, handler, `{"title":"30 минут","durationMinutes":30}`)
	hour := createMeetingTypeViaHTTP(t, handler, `{"title":"60 минут","durationMinutes":60}`)

	booked := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+thirty.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`)
	if booked.Code != http.StatusCreated {
		t.Fatalf("booking status = %d, want %d; body = %s", booked.Code, http.StatusCreated, booked.Body)
	}

	// 09:30–10:30 MSK overlaps the booked 10:00–10:30 MSK slot.
	overlapBefore := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+hour.ID+`","start":"2026-01-15T09:30:00Z","guestName":"Борис","guestContact":"boris@example.com"}`)
	assertSingleMessageError(t, overlapBefore, http.StatusConflict)

	// 10:00–11:00 MSK overlaps the same slot at its start.
	sameStart := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+hour.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Борис","guestContact":"boris@example.com"}`)
	assertSingleMessageError(t, sameStart, http.StatusConflict)

	// 10:30–11:30 MSK starts at the end of 10:00–10:30 MSK, so it is adjacent and allowed.
	adjacent := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+hour.ID+`","start":"2026-01-15T10:30:00Z","guestName":"Борис","guestContact":"boris@example.com"}`)
	if adjacent.Code != http.StatusCreated {
		t.Fatalf("adjacent booking status = %d, want %d; body = %s", adjacent.Code, http.StatusCreated, adjacent.Body)
	}

	// After 10:30–11:30 is booked, a 30-minute slot at 10:30 overlaps it.
	overlapAfter := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+thirty.ID+`","start":"2026-01-15T10:30:00Z","guestName":"Вера","guestContact":"vera@example.com"}`)
	assertSingleMessageError(t, overlapAfter, http.StatusConflict)
}

func TestCreateBookingRejectsPartialOverlapWithDifferentDurations(t *testing.T) {
	handler := newTestRouter(t)
	hour := createMeetingTypeViaHTTP(t, handler, `{"title":"60 минут","durationMinutes":60}`)
	half := createMeetingTypeViaHTTP(t, handler, `{"title":"30 минут","durationMinutes":30}`)

	// Book a 60-minute meeting at 10:00–11:00.
	booked := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+hour.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`)
	if booked.Code != http.StatusCreated {
		t.Fatalf("booking status = %d, want %d; body = %s", booked.Code, http.StatusCreated, booked.Body)
	}

	// A 30-minute meeting at 10:30–11:00 partially overlaps 10:00–11:00.
	overlap := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+half.ID+`","start":"2026-01-15T10:30:00Z","guestName":"Борис","guestContact":"boris@example.com"}`)
	assertSingleMessageError(t, overlap, http.StatusConflict)

	// The occupied interval is not offered as free slots for another meeting type.
	starts := listSlotStarts(t, handler, half.ID)
	for _, forbidden := range []string{"2026-01-15T10:00:00Z", "2026-01-15T10:30:00Z"} {
		for _, start := range starts {
			if start == forbidden {
				t.Fatalf("overlapping slot %s is still available for the 30-minute type", start)
			}
		}
	}
}

func TestCreateBookingAllowsAdjacentSlot(t *testing.T) {
	handler := newTestRouter(t)
	mt := createMeetingTypeViaHTTP(t, handler, `{"title":"30 минут","durationMinutes":30}`)

	first := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+mt.ID+`","start":"2026-01-15T10:00:00Z","guestName":"Анна","guestContact":"anna@example.com"}`)
	if first.Code != http.StatusCreated {
		t.Fatalf("first booking status = %d, want %d; body = %s", first.Code, http.StatusCreated, first.Body)
	}

	second := doRequest(t, handler, http.MethodPost, "/api/bookings",
		`{"meetingTypeId":"`+mt.ID+`","start":"2026-01-15T10:30:00Z","guestName":"Борис","guestContact":"boris@example.com"}`)
	if second.Code != http.StatusCreated {
		t.Fatalf("adjacent booking status = %d, want %d; body = %s", second.Code, http.StatusCreated, second.Body)
	}

	var got map[string]any
	if err := json.Unmarshal(second.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, second.Body)
	}
	if got["start"] != "2026-01-15T10:30:00Z" || got["end"] != "2026-01-15T11:00:00Z" {
		t.Fatalf("unexpected adjacent interval: %v", got)
	}
}

func TestCreateBookingRejectsOffGridAndOutsideWindowSlots(t *testing.T) {
	cases := []struct {
		name  string
		start string
	}{
		{name: "in the past", start: "2026-01-15T09:00:00Z"},
		{name: "before working hours", start: "2026-01-15T05:30:00Z"},
		{name: "off grid", start: "2026-01-15T10:15:00Z"},
		{name: "ends after working hours", start: "2026-01-15T14:45:00Z"},
		{name: "outside 14-day window", start: "2026-01-29T10:00:00Z"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			handler := newTestRouter(t)
			mt := createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок","durationMinutes":30}`)

			rec := doRequest(t, handler, http.MethodPost, "/api/bookings",
				`{"meetingTypeId":"`+mt.ID+`","start":"`+tc.start+`","guestName":"Анна","guestContact":"anna@example.com"}`)

			assertSingleMessageError(t, rec, http.StatusConflict)

			starts := listSlotStarts(t, handler, mt.ID)
			if starts[0] != "2026-01-15T10:00:00Z" {
				t.Fatalf("unavailable booking changed availability: %v", starts)
			}
		})
	}
}

func TestConcurrentCreateBookingSingleWinner(t *testing.T) {
	handler := newTestRouter(t)
	mt := createMeetingTypeViaHTTP(t, handler, `{"title":"Звонок","durationMinutes":30}`)
	body := `{"meetingTypeId":"` + mt.ID + `","start":"2026-01-15T10:00:00Z","guestName":"Гость","guestContact":"guest@example.com"}`

	const workers = 40
	statuses := make(chan int, workers)
	startCh := make(chan struct{})
	var wg sync.WaitGroup

	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodPost, "/api/bookings", strings.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			<-startCh
			handler.ServeHTTP(rec, req)
			statuses <- rec.Code
		}()
	}
	close(startCh)
	wg.Wait()
	close(statuses)

	created := 0
	conflicts := 0
	for status := range statuses {
		switch status {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
			conflicts++
		default:
			t.Fatalf("unexpected status %d", status)
		}
	}
	if created != 1 {
		t.Fatalf("successful bookings = %d, want 1", created)
	}
	if conflicts != workers-1 {
		t.Fatalf("conflict responses = %d, want %d", conflicts, workers-1)
	}

	starts := listSlotStarts(t, handler, mt.ID)
	for _, start := range starts {
		if start == "2026-01-15T10:00:00Z" {
			t.Fatalf("concurrently booked slot %s is still available", start)
		}
	}
}
