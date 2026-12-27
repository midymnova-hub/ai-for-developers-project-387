package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/booking"
)

func newTestRouter(t *testing.T) http.Handler {
	t.Helper()
	now := time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC)
	return newRouterWithClock(t, &now)
}

func newRouterWithClock(t *testing.T, now *time.Time) http.Handler {
	t.Helper()
	svc, err := booking.NewService(func() time.Time { return *now })
	if err != nil {
		t.Fatalf("new service: %v", err)
	}
	return NewRouter(svc)
}

func doRequest(t *testing.T, handler http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, path, nil)
	} else {
		req = httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func createMeetingTypeViaHTTP(t *testing.T, handler http.Handler, body string) meetingTypeResponse {
	t.Helper()
	rec := doRequest(t, handler, http.MethodPost, "/api/meeting-types", body)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create meeting type status = %d, want %d; body = %s", rec.Code, http.StatusCreated, rec.Body)
	}
	var mt meetingTypeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &mt); err != nil {
		t.Fatalf("decode meeting type: %v; body = %s", err, rec.Body)
	}
	return mt
}

func listSlotStarts(t *testing.T, handler http.Handler, meetingTypeID string) []string {
	t.Helper()
	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types/"+meetingTypeID+"/slots", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list slots status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	var slots []struct {
		Start string `json:"start"`
		End   string `json:"end"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &slots); err != nil {
		t.Fatalf("decode slots: %v; body = %s", err, rec.Body)
	}
	starts := make([]string, 0, len(slots))
	for _, slot := range slots {
		starts = append(starts, slot.Start)
	}
	return starts
}

func listBookingsViaHTTP(t *testing.T, handler http.Handler) []bookingResponse {
	t.Helper()
	rec := doRequest(t, handler, http.MethodGet, "/api/bookings", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list bookings status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}
	var got []bookingResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode bookings: %v; body = %s", err, rec.Body)
	}
	return got
}

func assertSingleMessageError(t *testing.T, rec *httptest.ResponseRecorder, wantStatus int) string {
	t.Helper()
	if rec.Code != wantStatus {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, wantStatus, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}
	var got map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode error response: %v; body = %s", err, rec.Body)
	}
	message, ok := got["message"].(string)
	if !ok || strings.TrimSpace(message) == "" {
		t.Fatalf("expected non-empty message, got %v", got)
	}
	if len(got) != 1 {
		t.Fatalf("error response should contain only message, got %v", got)
	}
	return message
}
