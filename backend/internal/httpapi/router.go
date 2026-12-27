package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/booking"
)

type healthResponse struct {
	Status string `json:"status"`
}

type meetingTypeResponse struct {
	ID              string `json:"id"`
	Title           string `json:"title"`
	Description     string `json:"description"`
	DurationMinutes int    `json:"durationMinutes"`
}

type createMeetingTypeRequest struct {
	Title           string `json:"title"`
	Description     string `json:"description"`
	DurationMinutes int    `json:"durationMinutes"`
}

type slotResponse struct {
	Start string `json:"start"`
	End   string `json:"end"`
}

type createBookingRequest struct {
	MeetingTypeID string `json:"meetingTypeId"`
	Start         string `json:"start"`
	GuestName     string `json:"guestName"`
	GuestContact  string `json:"guestContact"`
}

type bookingResponse struct {
	ID              string `json:"id"`
	MeetingTypeID   string `json:"meetingTypeId"`
	MeetingTypeName string `json:"meetingTypeName"`
	Start           string `json:"start"`
	End             string `json:"end"`
	GuestName       string `json:"guestName"`
	GuestContact    string `json:"guestContact"`
}

type apiError struct {
	Message string `json:"message"`
}

// NewRouter builds the HTTP API for the booking service.
func NewRouter(svc *booking.Service) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", handleHealth)
	mux.HandleFunc("GET /api/meeting-types", handleListMeetingTypes(svc))
	mux.HandleFunc("POST /api/meeting-types", handleCreateMeetingType(svc))
	mux.HandleFunc("GET /api/meeting-types/{id}/slots", handleListSlots(svc))
	mux.HandleFunc("GET /api/bookings", handleListBookings(svc))
	mux.HandleFunc("POST /api/bookings", handleCreateBooking(svc))
	return withJSONFallbackErrors(mux)
}

func handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, healthResponse{Status: "ok"})
}

func handleListMeetingTypes(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		types := svc.ListMeetingTypes()
		out := make([]meetingTypeResponse, 0, len(types))
		for _, mt := range types {
			out = append(out, toMeetingTypeResponse(mt))
		}
		writeJSON(w, http.StatusOK, out)
	}
}

func handleCreateMeetingType(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req createMeetingTypeRequest
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		mt, err := svc.CreateMeetingType(req.Title, req.Description, req.DurationMinutes)
		if err != nil {
			writeDomainError(w, err)
			return
		}

		writeJSON(w, http.StatusCreated, toMeetingTypeResponse(mt))
	}
}

func handleListSlots(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		slots, err := svc.AvailableSlots(r.PathValue("id"))
		if err != nil {
			writeDomainError(w, err)
			return
		}

		out := make([]slotResponse, 0, len(slots))
		for _, slot := range slots {
			out = append(out, slotResponse{
				Start: formatTimestamp(slot.Start),
				End:   formatTimestamp(slot.End),
			})
		}
		writeJSON(w, http.StatusOK, out)
	}
}

func handleListBookings(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		bookings := svc.ListUpcomingBookings()
		out := make([]bookingResponse, 0, len(bookings))
		for _, b := range bookings {
			out = append(out, toBookingResponse(b))
		}
		writeJSON(w, http.StatusOK, out)
	}
}

func handleCreateBooking(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req createBookingRequest
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid request body")
			return
		}
		start, err := time.Parse(time.RFC3339, req.Start)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid start time")
			return
		}

		b, err := svc.Book(req.MeetingTypeID, start, req.GuestName, req.GuestContact)
		if err != nil {
			writeDomainError(w, err)
			return
		}

		writeJSON(w, http.StatusCreated, toBookingResponse(b))
	}
}

func toMeetingTypeResponse(mt booking.MeetingType) meetingTypeResponse {
	return meetingTypeResponse{
		ID:              mt.ID,
		Title:           mt.Title,
		Description:     mt.Description,
		DurationMinutes: mt.DurationMinutes,
	}
}

func toBookingResponse(b booking.Booking) bookingResponse {
	return bookingResponse{
		ID:              b.ID,
		MeetingTypeID:   b.MeetingTypeID,
		MeetingTypeName: b.MeetingTypeName,
		Start:           formatTimestamp(b.Start),
		End:             formatTimestamp(b.End),
		GuestName:       b.GuestName,
		GuestContact:    b.GuestContact,
	}
}

func formatTimestamp(t time.Time) string {
	return t.UTC().Format(time.RFC3339)
}

func writeDomainError(w http.ResponseWriter, err error) {
	status, message := domainErrorStatusMessage(err)
	writeError(w, status, message)
}

func domainErrorStatusMessage(err error) (int, string) {
	var validationErr *booking.ValidationError
	switch {
	case errors.As(err, &validationErr):
		return http.StatusBadRequest, validationErr.Message
	case errors.Is(err, booking.ErrInvalidInput):
		return http.StatusBadRequest, "invalid input"
	case errors.Is(err, booking.ErrNotFound):
		return http.StatusNotFound, "meeting type not found"
	case errors.Is(err, booking.ErrSlotUnavailable):
		return http.StatusConflict, "slot is unavailable"
	default:
		return http.StatusInternalServerError, "internal server error"
	}
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return errors.New("unexpected trailing data")
	}
	return nil
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, apiError{Message: message})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// withJSONFallbackErrors converts the standard ServeMux plain-text 404/405
// responses into the API's {message} JSON error shape.
func withJSONFallbackErrors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		next.ServeHTTP(&jsonFallbackWriter{ResponseWriter: w}, r)
	})
}

type jsonFallbackWriter struct {
	http.ResponseWriter
	replaced bool
}

func (w *jsonFallbackWriter) WriteHeader(status int) {
	isFallbackStatus := status == http.StatusNotFound || status == http.StatusMethodNotAllowed
	hasJSONContentType := strings.HasPrefix(w.Header().Get("Content-Type"), "application/json")
	if !isFallbackStatus || hasJSONContentType {
		w.ResponseWriter.WriteHeader(status)
		return
	}

	message := "not found"
	if status == http.StatusMethodNotAllowed {
		message = "method not allowed"
	}
	w.Header().Del("Content-Length")
	w.Header().Set("Content-Type", "application/json")
	w.ResponseWriter.WriteHeader(status)
	_ = json.NewEncoder(w.ResponseWriter).Encode(apiError{Message: message})
	w.replaced = true
}

func (w *jsonFallbackWriter) Write(p []byte) (int, error) {
	if w.replaced {
		return len(p), nil
	}
	return w.ResponseWriter.Write(p)
}
