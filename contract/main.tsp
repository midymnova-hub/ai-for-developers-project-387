import "@typespec/http";
import "@typespec/openapi3";

using Http;

@service(#{ title: "Call Calendar API" })
namespace CallCalendar;

model HealthResponse {
  status: string;
}

model MeetingTypeCreate {
  title: string;
  description?: string;
  durationMinutes: int32;
}

model MeetingType {
  id: string;
  title: string;
  description: string;
  durationMinutes: int32;
}

model Slot {
  start: utcDateTime;
  end: utcDateTime;
}

model BookingCreate {
  meetingTypeId: string;
  start: utcDateTime;
  guestName: string;
  guestContact: string;
}

model Booking {
  id: string;
  meetingTypeId: string;
  meetingTypeName: string;
  start: utcDateTime;
  end: utcDateTime;
  guestName: string;
  guestContact: string;
}

model ApiError {
  message: string;
}

model BadRequestResponse {
  @statusCode statusCode: 400;
  @body body: ApiError;
}

model NotFoundResponse {
  @statusCode statusCode: 404;
  @body body: ApiError;
}

model ConflictResponse {
  @statusCode statusCode: 409;
  @body body: ApiError;
}

model MeetingTypeCreatedResponse {
  @statusCode statusCode: 201;
  @body body: MeetingType;
}

model BookingCreatedResponse {
  @statusCode statusCode: 201;
  @body body: Booking;
}

@route("/health")
@get
op health(): HealthResponse;

@route("/api/meeting-types")
@get
op listMeetingTypes(): MeetingType[];

@route("/api/meeting-types")
@post
op createMeetingType(@body body: MeetingTypeCreate):
  | MeetingTypeCreatedResponse
  | BadRequestResponse;

@route("/api/meeting-types/{id}/slots")
@get
op listSlots(@path id: string): Slot[] | NotFoundResponse;

@route("/api/bookings")
@post
op createBooking(@body body: BookingCreate):
  | BookingCreatedResponse
  | BadRequestResponse
  | NotFoundResponse
  | ConflictResponse;

@route("/api/bookings")
@get
op listBookings(): Booking[];
