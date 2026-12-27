# EventHive backend

The API requires Node.js and PostgreSQL.

## Run locally

1. Copy `.env.example` to `.env` and set `DATABASE_URL` and `JWT_SECRET`.
2. Install dependencies with `npm install`.
3. Create an empty `eventhive` database if your PostgreSQL provider does not create one automatically.
4. Apply the schema with `npx prisma migrate dev`.
5. Start the API with `npm run dev`.

Set `CORS_ORIGIN` to a comma-separated list of allowed frontend origins when
running the React app outside Vite's development proxy. The default is
`http://localhost:5173`.

The API also opens a Socket.IO connection on the same HTTP server. Event
creation, updates, and deletion emit `events:changed`. RSVP operations emit
`events:rsvp-changed` with the event ID and attendee count.

Event posters are optional JPEG, PNG, or WebP files up to 5 MB. They are stored
in `uploads/events`, served from `/uploads/events`, and replaced or removed
when the event poster changes or the event is deleted.

The Prisma schema is in `prisma/schema.prisma`. Event and user data are stored in PostgreSQL.

The API exposes:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/events?page=1&perPage=10&venueType=physical&category=arts&search=gallery&dateRange=this-week&timeZone=America%2FLos_Angeles&sort=popular`
- `GET /api/events/:eventId`
- `POST /api/events/:eventId/rsvp`
- `DELETE /api/events/:eventId/rsvp`
- `POST /api/events`
- `PUT /api/events/:eventId`
- `DELETE /api/events/:eventId`

Event detail reads are public. Supplying an optional valid token includes the
attendee count and the caller's RSVP state. RSVP actions, event creation, and
event updates/deletion require:

```text
Authorization: Bearer <token>
```

New events are assigned to the authenticated user. Existing events remain
available for public reads, but events without an assigned owner cannot be
updated or deleted through the API.

Events must use one of the supported categories: `music`, `technology`,
`sports`, `education`, `community`, or `arts`. Existing events are migrated to
the `community` category.

The event list also accepts `dateRange=today`, `dateRange=this-week`, or
`dateRange=upcoming`. Today and this-week windows use the supplied IANA
`timeZone`; weeks begin on Monday.

The optional `sort` parameter accepts `soonest` (default), `newest`, or
`popular`. Popular events are ordered by RSVP count, then by start time.
