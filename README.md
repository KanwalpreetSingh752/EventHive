# EventHive

EventHive is an event discovery and management application for bringing people
together. It pairs a React single-page app with an Express API, PostgreSQL
persistence, and Socket.IO updates.

## Features

- Browse public events with pagination, text search, venue-type, and category
  filtering, date ranges, and sorting.
- Categorize events as music, technology, sports, education, community, or arts.
- Create accounts and sign in with JWT authentication.
- Create, edit, and delete events; management actions are limited to the event
  owner.
- Support in-person and online events, timezone-aware dates, and optional event
  poster uploads.
- RSVP through the API, with one RSVP per user per event and safe repeated
  join/cancel requests.
- Return attendee counts and the signed-in user's RSVP state from event detail
  requests; broadcast RSVP count updates in real time.

## Architecture

```mermaid
flowchart LR
  subgraph client["Browser"]
    spa["React SPA"]
  end

  subgraph api["EventHive API"]
    express["Express API\nroutes and static uploads"]
    routes["Routes and middleware\nJWT auth and validation"]
    controllers["Controllers"]
    prisma["Prisma Client"]
    realtime["Socket.IO\nattached to the same server"]
    posters[(Event poster files)]
  end

  database[(PostgreSQL)]

  spa -->|"REST requests: /api/*"| express
  express --> routes
  routes --> controllers
  controllers --> prisma
  prisma --> database
  routes -->|"Multer upload"| posters
  express -->|"Serve /uploads/events"| posters
  spa <-->|Socket.IO| realtime
```

During development, Vite proxies `/api` and `/uploads` requests to the backend.
It also proxies `/socket.io` with WebSocket support. Socket.IO runs on the
backend's HTTP server.

## Technology

| Area | Technology |
| --- | --- |
| Frontend | React, React Router, Vite |
| API | Node.js, Express |
| Database | PostgreSQL, Prisma |
| Authentication | JWT, bcrypt |
| Realtime | Socket.IO |
| Validation and tests | express-validator, Vitest, Oxlint |

## Getting started

### Requirements

- Node.js 20.19+ or 22.12+
- PostgreSQL

### 1. Configure and start the backend

```powershell
cd backend
Copy-Item .env.example .env
npm install
```

Edit `.env` in the `backend` directory and set `DATABASE_URL` to your
PostgreSQL connection string and `JWT_SECRET` to a long, private random value.
The example file also documents optional settings.

Create the database if your PostgreSQL provider does not create it for you,
then apply the migrations and generate Prisma Client:

```powershell
npx prisma migrate dev
npm run db:generate
npm run dev
```

The API listens on `http://localhost:3000` by default.

### 2. Start the frontend

In a second terminal, from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). Its
development proxy forwards API, poster, and Socket.IO requests to
`http://localhost:3000`. If you change the backend port, update the proxy
target in `frontend/vite.config.js`.

## Configuration

Backend settings are read from `backend/.env`.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection URL used by Prisma. |
| `JWT_SECRET` | Yes | — | Secret used to sign and verify authentication tokens. |
| `PORT` | No | `3000` | HTTP and Socket.IO server port. |
| `JWT_EXPIRES_IN` | No | `1h` | JWT lifetime accepted by `jsonwebtoken`, for example `1h` or `7d`. |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated list of allowed browser origins. |

Do not commit `.env` files or production secrets.

## API

All API routes are prefixed with `/api`. Protected requests use:

```http
Authorization: Bearer <token>
```

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Check API health. |
| `POST` | `/api/auth/signup` | Public | Create an account. |
| `POST` | `/api/auth/login` | Public | Sign in and receive a JWT. |
| `GET` | `/api/events` | Public | List events; accepts `page`, `perPage`, `venueType`, `category`, `search`, `dateRange`, `timeZone`, and `sort`. |
| `GET` | `/api/events/:eventId` | Public; optional Bearer token | Get event details, attendee count, and the caller's RSVP state when authenticated. |
| `POST` | `/api/events` | Authenticated | Create an event. |
| `PUT` | `/api/events/:eventId` | Event owner | Update an event. |
| `DELETE` | `/api/events/:eventId` | Event owner | Delete an event. |
| `POST` | `/api/events/:eventId/rsvp` | Authenticated | RSVP to an event. Repeated requests do not create duplicate RSVPs. |
| `DELETE` | `/api/events/:eventId/rsvp` | Authenticated | Cancel the caller's RSVP. |

Event detail responses add `attendeeCount` and `isAttending` to the `event`
object. Without a token, `isAttending` is `false`; a supplied invalid or expired
token is rejected.

RSVP mutation responses include the caller's resulting state and the current
count:

```json
{
  "message": "event RSVP saved successfully",
  "rsvp": {
    "isAttending": true,
    "attendeeCount": 3
  }
}
```

Event creation and updates accept event fields as JSON or as multipart form
data when uploading a poster. Poster uploads are optional JPEG, PNG, or WebP
images up to 5 MB. Each event must have one of the categories `music`,
`technology`, `sports`, `education`, `community`, or `arts`.

Event list date filters accept `dateRange=today`, `dateRange=this-week`, or
`dateRange=upcoming`. `today` and `this-week` use the supplied IANA `timeZone`
and include only events starting between now and the end of that local period.
The week begins on Monday.

The `sort` parameter accepts `soonest` (the default), `newest`, or `popular`.
Popular events are ordered by RSVP count, with start time breaking ties.

## Realtime events

The Socket.IO server shares the API's HTTP server. It broadcasts:

- `events:changed` after event creation, update, or deletion.
- `events:rsvp-changed` after an RSVP operation, with `{ eventId,
  attendeeCount }`. Attendee identities are not broadcast.

## Data model

- **User** owns events and may RSVP to many events.
- **Event** stores event details and an optional owner.
- **EventAttendee** joins users to events. Its composite key on `eventId` and
  `userId` enforces one RSVP per user per event. RSVP records are removed when
  their event or user is deleted.

The Prisma schema and versioned migrations are in `backend/prisma`.

## Development commands

Run commands from their respective package directory.

### Backend (`backend`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API with Nodemon. |
| `npm start` | Start the API. |
| `npm test` | Run the Vitest suite. |
| `npm run db:generate` | Regenerate Prisma Client. |
| `npx prisma migrate dev` | Create and apply database migrations during development. |

### Frontend (`frontend`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run lint` | Run Oxlint. |
| `npm run build` | Build the production frontend into `frontend/dist`. |
| `npm run preview` | Preview the production build locally. |

## Project structure

```text
backend/
  controllers/       Request handlers
  middleware/        Authentication and upload handling
  prisma/            Schema and database migrations
  routes/            Express route definitions
  test/              Backend tests
  util/              Prisma and poster helpers
  app.js             API setup and server startup
  socket.js          Socket.IO setup and event broadcasts

frontend/
  src/
    components/      Shared React components
    context/         Authentication state
    pages/           Application pages
    util/            API, date, and socket helpers
  vite.config.js     Development proxy and build configuration
```
