# EventHive frontend

React pages for signup, login, event discovery, event details, and event management.

## Run locally

1. Start the backend from `backend` with `npm run dev`.
2. Install frontend dependencies with `npm install`.
3. Start Vite with `npm run dev`.

Vite proxies `/api`, `/uploads`, and `/socket.io` requests to
`http://localhost:3000`. The Socket.IO proxy supports WebSocket upgrades.

## Pages

- `/` — paginated event listing with venue-type filtering
- `/login` and `/signup` — account access
- `/events/:eventId` — public event details
- `/events/new` — create an event (requires login)
- `/events/:eventId/edit` — edit an event you created (requires login)
