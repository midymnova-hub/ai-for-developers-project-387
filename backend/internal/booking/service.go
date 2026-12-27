package booking

import (
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"
	_ "time/tzdata"
)

const (
	Timezone         = "Europe/Moscow"
	WindowDays       = 14
	SlotStep         = 30 * time.Minute
	WorkdayStartHour = 9
	WorkdayEndHour   = 18
)

var (
	ErrInvalidInput    = errors.New("invalid input")
	ErrNotFound        = errors.New("not found")
	ErrSlotUnavailable = errors.New("slot unavailable")
)

// ValidationError describes invalid user input while still matching ErrInvalidInput.
type ValidationError struct {
	Message string
}

func (e *ValidationError) Error() string {
	return ErrInvalidInput.Error() + ": " + e.Message
}

func (e *ValidationError) Unwrap() error {
	return ErrInvalidInput
}

func newValidationError(message string) error {
	return &ValidationError{Message: message}
}

type MeetingType struct {
	ID              string
	Title           string
	Description     string
	DurationMinutes int
}

type Slot struct {
	Start time.Time
	End   time.Time
}

type Booking struct {
	ID              string
	MeetingTypeID   string
	MeetingTypeName string
	Start           time.Time
	End             time.Time
	GuestName       string
	GuestContact    string
}

type Service struct {
	now func() time.Time
	loc *time.Location

	mu           sync.Mutex
	meetingTypes []*MeetingType
	bookings     []Booking
	nextTypeID   int
	nextBookID   int
}

func NewService(now func() time.Time) (*Service, error) {
	loc, err := time.LoadLocation(Timezone)
	if err != nil {
		return nil, fmt.Errorf("load timezone %s: %w", Timezone, err)
	}
	if now == nil {
		now = time.Now
	}
	return &Service{now: now, loc: loc}, nil
}

func (s *Service) CreateMeetingType(title, description string, durationMinutes int) (MeetingType, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return MeetingType{}, newValidationError("title is required")
	}
	maxMinutes := (WorkdayEndHour - WorkdayStartHour) * 60
	if durationMinutes <= 0 || durationMinutes > maxMinutes {
		return MeetingType{}, newValidationError(fmt.Sprintf("duration must be between 1 and %d minutes", maxMinutes))
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	s.nextTypeID++
	mt := &MeetingType{
		ID:              fmt.Sprintf("mt-%d", s.nextTypeID),
		Title:           title,
		Description:     strings.TrimSpace(description),
		DurationMinutes: durationMinutes,
	}
	s.meetingTypes = append(s.meetingTypes, mt)
	return *mt, nil
}

func (s *Service) ListMeetingTypes() []MeetingType {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := make([]MeetingType, 0, len(s.meetingTypes))
	for _, mt := range s.meetingTypes {
		result = append(result, *mt)
	}
	return result
}

func (s *Service) AvailableSlots(meetingTypeID string) ([]Slot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	mt, err := s.findMeetingTypeLocked(meetingTypeID)
	if err != nil {
		return nil, err
	}
	return s.availableSlotsLocked(mt), nil
}

func (s *Service) Book(meetingTypeID string, start time.Time, guestName, guestContact string) (Booking, error) {
	guestName = strings.TrimSpace(guestName)
	guestContact = strings.TrimSpace(guestContact)
	if guestName == "" || guestContact == "" {
		return Booking{}, newValidationError("guest name and contact are required")
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	mt, err := s.findMeetingTypeLocked(meetingTypeID)
	if err != nil {
		return Booking{}, err
	}

	start = start.In(s.loc)
	slot, ok := findSlot(s.availableSlotsLocked(mt), start)
	if !ok {
		return Booking{}, ErrSlotUnavailable
	}

	s.nextBookID++
	b := Booking{
		ID:              fmt.Sprintf("bk-%d", s.nextBookID),
		MeetingTypeID:   mt.ID,
		MeetingTypeName: mt.Title,
		Start:           slot.Start,
		End:             slot.End,
		GuestName:       guestName,
		GuestContact:    guestContact,
	}
	s.bookings = append(s.bookings, b)
	return b, nil
}

func (s *Service) ListUpcomingBookings() []Booking {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := s.now().In(s.loc)
	result := make([]Booking, 0, len(s.bookings))
	for _, b := range s.bookings {
		if !b.Start.Before(now) {
			result = append(result, b)
		}
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].Start.Equal(result[j].Start) {
			return result[i].ID < result[j].ID
		}
		return result[i].Start.Before(result[j].Start)
	})
	return result
}

func (s *Service) findMeetingTypeLocked(id string) (*MeetingType, error) {
	for _, mt := range s.meetingTypes {
		if mt.ID == id {
			return mt, nil
		}
	}
	return nil, ErrNotFound
}

func (s *Service) availableSlotsLocked(mt *MeetingType) []Slot {
	now := s.now().In(s.loc)
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, s.loc)
	duration := time.Duration(mt.DurationMinutes) * time.Minute

	slots := make([]Slot, 0)
	for d := 0; d < WindowDays; d++ {
		dayStart := day.AddDate(0, 0, d)
		workStart := dayStart.Add(time.Duration(WorkdayStartHour) * time.Hour)
		workEnd := dayStart.Add(time.Duration(WorkdayEndHour) * time.Hour)

		for start := workStart; !start.Add(duration).After(workEnd); start = start.Add(SlotStep) {
			if start.Before(now) {
				continue
			}
			end := start.Add(duration)
			if s.overlapsAnyLocked(start, end) {
				continue
			}
			slots = append(slots, Slot{Start: start, End: end})
		}
	}
	return slots
}

func (s *Service) overlapsAnyLocked(start, end time.Time) bool {
	for _, b := range s.bookings {
		if start.Before(b.End) && b.Start.Before(end) {
			return true
		}
	}
	return false
}

func findSlot(slots []Slot, start time.Time) (Slot, bool) {
	for _, slot := range slots {
		if slot.Start.Equal(start) {
			return slot, true
		}
	}
	return Slot{}, false
}
