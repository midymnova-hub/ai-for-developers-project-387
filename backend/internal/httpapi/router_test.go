package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/booking"
)

func TestCreateMeetingTypeReturnsCreated(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Звонок с клиентом","description":"Обсуждение проекта","durationMinutes":30}`)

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
	if got["title"] != "Звонок с клиентом" || got["description"] != "Обсуждение проекта" || got["durationMinutes"] != float64(30) {
		t.Fatalf("unexpected response body: %v", got)
	}
}

func TestListMeetingTypesReturnsEmptyArray(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types", "")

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

func TestListMeetingTypesIncludesCreatedType(t *testing.T) {
	handler := newTestRouter(t)

	created := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Звонок с клиентом","description":"Обсуждение проекта","durationMinutes":30}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status = %d, want %d; body = %s", created.Code, http.StatusCreated, created.Body)
	}
	second := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Знакомство","durationMinutes":60}`)
	if second.Code != http.StatusCreated {
		t.Fatalf("create second status = %d, want %d; body = %s", second.Code, http.StatusCreated, second.Body)
	}

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}

	var got []map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if len(got) != 2 {
		t.Fatalf("meeting types count = %d, want 2: %v", len(got), got)
	}
	if got[0]["id"] == "" || got[0]["id"] == nil {
		t.Fatalf("missing id in first type: %v", got[0])
	}
	if got[0]["title"] != "Звонок с клиентом" || got[0]["description"] != "Обсуждение проекта" || got[0]["durationMinutes"] != float64(30) {
		t.Fatalf("unexpected first meeting type: %v", got[0])
	}
	if got[1]["title"] != "Знакомство" || got[1]["description"] != "" || got[1]["durationMinutes"] != float64(60) {
		t.Fatalf("unexpected second meeting type: %v", got[1])
	}
}

func TestCreateMeetingTypeRejectsInvalidInput(t *testing.T) {
	cases := []struct {
		name        string
		body        string
		wantMessage string
	}{
		{name: "empty title", body: `{"title":"","description":"Описание","durationMinutes":30}`, wantMessage: "title is required"},
		{name: "blank title", body: `{"title":"   ","durationMinutes":30}`, wantMessage: "title is required"},
		{name: "zero duration", body: `{"title":"Звонок","durationMinutes":0}`, wantMessage: "duration must be between 1 and 540 minutes"},
		{name: "negative duration", body: `{"title":"Звонок","durationMinutes":-15}`, wantMessage: "duration must be between 1 and 540 minutes"},
		{name: "duration longer than workday", body: `{"title":"Звонок","durationMinutes":541}`, wantMessage: "duration must be between 1 and 540 minutes"},
		{name: "malformed json", body: `{"title":`, wantMessage: "invalid request body"},
		{name: "wrong duration type", body: `{"title":"Звонок","durationMinutes":"30"}`, wantMessage: "invalid request body"},
		{name: "empty body", body: ``, wantMessage: "invalid request body"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			handler := newTestRouter(t)

			rec := doRequest(t, handler, http.MethodPost, "/api/meeting-types", tc.body)
			if message := assertSingleMessageError(t, rec, http.StatusBadRequest); message != tc.wantMessage {
				t.Fatalf("message = %q, want %q", message, tc.wantMessage)
			}

			list := doRequest(t, handler, http.MethodGet, "/api/meeting-types", "")
			if got := strings.TrimSpace(list.Body.String()); got != "[]" {
				t.Fatalf("invalid request was stored: %s", got)
			}
		})
	}
}

func TestListSlotsReturnsAvailableSlots(t *testing.T) {
	handler := newTestRouter(t)

	created := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Звонок с клиентом","durationMinutes":30}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status = %d, want %d; body = %s", created.Code, http.StatusCreated, created.Body)
	}
	var mt meetingTypeResponse
	if err := json.Unmarshal(created.Body.Bytes(), &mt); err != nil {
		t.Fatalf("decode created meeting type: %v; body = %s", err, created.Body)
	}

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types/"+mt.ID+"/slots", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}

	var got []struct {
		Start string `json:"start"`
		End   string `json:"end"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if len(got) == 0 {
		t.Fatal("expected available slots")
	}

	loc, err := time.LoadLocation(booking.Timezone)
	if err != nil {
		t.Fatalf("load location: %v", err)
	}
	firstStart, err := time.Parse(time.RFC3339, got[0].Start)
	if err != nil {
		t.Fatalf("parse first start %q: %v", got[0].Start, err)
	}
	if want := time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC); !firstStart.Equal(want) {
		t.Fatalf("first start = %s, want %s", firstStart, want)
	}

	last := got[len(got)-1]
	lastStart, err := time.Parse(time.RFC3339, last.Start)
	if err != nil {
		t.Fatalf("parse last start %q: %v", last.Start, err)
	}
	lastEnd, err := time.Parse(time.RFC3339, last.End)
	if err != nil {
		t.Fatalf("parse last end %q: %v", last.End, err)
	}
	if want := time.Date(2026, 1, 28, 17, 30, 0, 0, loc); !lastStart.Equal(want) {
		t.Fatalf("last start = %s, want %s", lastStart, want)
	}
	if want := time.Date(2026, 1, 28, 18, 0, 0, 0, loc); !lastEnd.Equal(want) {
		t.Fatalf("last end = %s, want %s", lastEnd, want)
	}

	for _, raw := range got {
		start, err := time.Parse(time.RFC3339, raw.Start)
		if err != nil {
			t.Fatalf("parse start %q: %v", raw.Start, err)
		}
		end, err := time.Parse(time.RFC3339, raw.End)
		if err != nil {
			t.Fatalf("parse end %q: %v", raw.End, err)
		}
		if !strings.HasSuffix(raw.Start, "Z") || !strings.HasSuffix(raw.End, "Z") {
			t.Fatalf("slot timestamps must be UTC: %s-%s", raw.Start, raw.End)
		}
		if end.Sub(start) != 30*time.Minute {
			t.Fatalf("slot duration = %s, want 30m: %s-%s", end.Sub(start), raw.Start, raw.End)
		}
		localStart := start.In(loc)
		localEnd := end.In(loc)
		if localStart.Hour() < booking.WorkdayStartHour || localEnd.After(time.Date(localEnd.Year(), localEnd.Month(), localEnd.Day(), booking.WorkdayEndHour, 0, 0, 0, loc)) {
			t.Fatalf("slot outside working hours: %s-%s", localStart, localEnd)
		}
		if localStart.Before(time.Date(2026, 1, 15, 13, 0, 0, 0, loc)) {
			t.Fatalf("slot in the past: %s", localStart)
		}
	}
}

func TestListSlotsForUnknownMeetingTypeReturnsNotFound(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types/missing/slots", "")

	if message := assertSingleMessageError(t, rec, http.StatusNotFound); message != "meeting type not found" {
		t.Fatalf("message = %q, want %q", message, "meeting type not found")
	}
}

func TestListSlotsExcludesBookedIntervals(t *testing.T) {
	loc, err := time.LoadLocation(booking.Timezone)
	if err != nil {
		t.Fatalf("load location: %v", err)
	}
	svc, err := booking.NewService(func() time.Time {
		return time.Date(2026, 1, 15, 9, 0, 0, 0, loc)
	})
	if err != nil {
		t.Fatalf("new service: %v", err)
	}
	thirty, err := svc.CreateMeetingType("30 минут", "", 30)
	if err != nil {
		t.Fatalf("create meeting type: %v", err)
	}
	if _, err := svc.Book(thirty.ID, time.Date(2026, 1, 15, 10, 0, 0, 0, loc), "Анна", "anna@example.com"); err != nil {
		t.Fatalf("book: %v", err)
	}
	handler := NewRouter(svc)

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types/"+thirty.ID+"/slots", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	var got []struct {
		Start string `json:"start"`
		End   string `json:"end"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	booked := time.Date(2026, 1, 15, 10, 0, 0, 0, loc)
	for _, raw := range got {
		start, err := time.Parse(time.RFC3339, raw.Start)
		if err != nil {
			t.Fatalf("parse start %q: %v", raw.Start, err)
		}
		if start.Equal(booked) {
			t.Fatalf("booked slot %s is still returned", raw.Start)
		}
	}
	firstStart, err := time.Parse(time.RFC3339, got[0].Start)
	if err != nil {
		t.Fatalf("parse first start: %v", err)
	}
	if want := time.Date(2026, 1, 15, 9, 0, 0, 0, loc); !firstStart.Equal(want) {
		t.Fatalf("first available slot = %s, want %s", firstStart, want)
	}
}

func TestHealthReturnsOK(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodGet, "/health", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	var got map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if got["status"] != "ok" {
		t.Fatalf("health body = %v, want status ok", got)
	}
}

func TestUnknownRoutesAndMethodsReturnJSONErrors(t *testing.T) {
	cases := []struct {
		name       string
		method     string
		path       string
		wantStatus int
	}{
		{name: "unknown api path", method: http.MethodGet, path: "/api/unknown", wantStatus: http.StatusNotFound},
		{name: "unknown root path", method: http.MethodGet, path: "/unknown", wantStatus: http.StatusNotFound},
		{name: "unknown nested path", method: http.MethodGet, path: "/api/meeting-types/mt-1", wantStatus: http.StatusNotFound},
		{name: "delete meeting types", method: http.MethodDelete, path: "/api/meeting-types", wantStatus: http.StatusMethodNotAllowed},
		{name: "put meeting types", method: http.MethodPut, path: "/api/meeting-types", wantStatus: http.StatusMethodNotAllowed},
		{name: "post health", method: http.MethodPost, path: "/health", wantStatus: http.StatusMethodNotAllowed},
		{name: "delete slots", method: http.MethodDelete, path: "/api/meeting-types/mt-1/slots", wantStatus: http.StatusMethodNotAllowed},
		{name: "put bookings", method: http.MethodPut, path: "/api/bookings", wantStatus: http.StatusMethodNotAllowed},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			handler := newTestRouter(t)

			rec := doRequest(t, handler, tc.method, tc.path, "")

			message := assertSingleMessageError(t, rec, tc.wantStatus)
			if tc.wantStatus == http.StatusMethodNotAllowed && rec.Header().Get("Allow") == "" {
				t.Fatalf("Allow header missing on 405 response")
			}
			if tc.wantStatus == http.StatusMethodNotAllowed && message != "method not allowed" {
				t.Fatalf("message = %q, want %q", message, "method not allowed")
			}
			if tc.wantStatus == http.StatusNotFound && message != "not found" {
				t.Fatalf("message = %q, want %q", message, "not found")
			}
		})
	}
}
