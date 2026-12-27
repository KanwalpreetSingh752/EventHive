import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/eventhive';
process.env.JWT_SECRET = 'test-secret';

const healthController = require('../controllers/health');
const authController = require('../controllers/auth');
const eventsController = require('../controllers/events');
const eventRoutes = require('../routes/events');
const isAuth = require('../middleware/auth');
const optionalAuth = require('../middleware/optional-auth');
const prisma = require('../util/prisma');
const socket = require('../socket');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { PassThrough } = require('stream');
const poster = require('../util/poster');
const uploadPoster = require('../middleware/upload-poster');
const { validationResult, query } = require('express-validator');

function createResponse() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis()
  };
}

describe('EventHive API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('reports API health', () => {
    const response = createResponse();

    healthController.getHealth({}, response);

    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ status: 'ok' });
  });

  it('requires authentication for protected routes', () => {
    const request = {
      get: vi.fn().mockReturnValue(undefined)
    };

    expect(() => isAuth(request, createResponse(), vi.fn())).toThrow(
      'Authentication required'
    );
  });

  it('allows anonymous event detail requests through optional auth', () => {
    const detailRoute = eventRoutes.stack.find((layer) =>
      layer.route?.path === '/:eventId' && layer.route.methods.get
    );
    const request = {
      get: vi.fn().mockReturnValue(undefined)
    };
    const next = vi.fn();

    optionalAuth(request, createResponse(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(request.userId).toBeUndefined();
    expect(detailRoute.route.stack[0].handle).toBe(optionalAuth);
  });

  it('uses a valid optional token and rejects an invalid one', () => {
    const validRequest = {
      get: vi.fn().mockReturnValue(
        `Bearer ${jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET)}`
      )
    };
    const validNext = vi.fn();

    optionalAuth(validRequest, createResponse(), validNext);

    expect(validRequest.userId).toBe('user-1');
    expect(validNext).toHaveBeenCalledOnce();

    const invalidRequest = {
      get: vi.fn().mockReturnValue('Bearer invalid-token')
    };
    const invalidNext = vi.fn();

    optionalAuth(invalidRequest, createResponse(), invalidNext);

    expect(invalidNext).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401 })
    );
  });

  it('rejects signup when the email already exists', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com'
    });
    const next = vi.fn();

    authController.signup({
      body: {
        name: 'Person',
        email: 'person@example.com',
        password: 'password123'
      }
    }, createResponse(), next);

    await vi.waitFor(() => {
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 409 })
      );
    });
  });

  it('logs in a user with valid credentials', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: 'user-1',
      name: 'Person',
      email: 'person@example.com',
      passwordHash: 'hash'
    });
    vi.spyOn(bcrypt, 'compare').mockResolvedValue(true);
    vi.spyOn(jwt, 'sign').mockReturnValue('test-token');
    const response = createResponse();

    authController.login({
      body: {
        email: 'person@example.com',
        password: 'password123'
      }
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(response.status).toHaveBeenCalledWith(200);
      expect(response.json).toHaveBeenCalledWith(
        expect.objectContaining({ token: 'test-token' })
      );
    });
  });

  it('returns 422 for invalid pagination', async () => {
    const request = { query: { page: '0', perPage: '101' } };
    const validators = [
      query('page').optional().isInt({ min: 1 }),
      query('perPage').optional().isInt({ min: 1, max: 100 }),
      query('dateRange').optional().isIn(['today', 'this-week', 'upcoming']),
      query('sort').optional().isIn(['soonest', 'newest', 'popular'])
    ];

    for (const validator of validators) {
      await validator.run(request);
    }

    expect(validationResult(request).isEmpty()).toBe(false);
  });

  it('returns paginated events', async () => {
    vi.spyOn(prisma.event, 'findMany').mockResolvedValue([{ id: 'event-1' }]);
    vi.spyOn(prisma.event, 'count').mockResolvedValue(1);
    const response = createResponse();

    eventsController.getEvents({
      query: { page: '1', perPage: '10' }
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(response.status).toHaveBeenCalledWith(200);
      expect(response.json).toHaveBeenCalledWith(
        expect.objectContaining({
          pagination: expect.objectContaining({
            page: 1,
            perPage: 10,
            totalItems: 1,
            totalPages: 1
          })
        })
      );
    });
  });

  it.each([
    [undefined, [{ startAt: 'asc' }, { id: 'asc' }]],
    ['soonest', [{ startAt: 'asc' }, { id: 'asc' }]],
    ['newest', [{ createdAt: 'desc' }, { id: 'asc' }]],
    ['popular', [
      { attendees: { _count: 'desc' } },
      { startAt: 'asc' },
      { id: 'asc' }
    ]]
  ])('sorts event results by %s', (sort, orderBy) => {
    const findMany = vi.spyOn(prisma.event, 'findMany').mockResolvedValue([]);

    eventsController.getEvents({
      query: { sort: sort }
    }, createResponse(), vi.fn());

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: orderBy })
    );
  });

  it('filters events by category alongside other list filters', async () => {
    const findMany = vi.spyOn(prisma.event, 'findMany').mockResolvedValue([]);
    const count = vi.spyOn(prisma.event, 'count').mockResolvedValue(0);
    const response = createResponse();

    eventsController.getEvents({
      query: {
        page: '1',
        perPage: '10',
        venueType: 'physical',
        category: 'arts',
        search: 'gallery'
      }
    }, response, vi.fn());

    const expectedWhere = {
      venueType: 'physical',
      category: 'arts',
      OR: [
        { title: { contains: 'gallery', mode: 'insensitive' } },
        { description: { contains: 'gallery', mode: 'insensitive' } },
        { venue: { contains: 'gallery', mode: 'insensitive' } }
      ]
    };

    await vi.waitFor(() => {
      expect(response.status).toHaveBeenCalledWith(200);
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expectedWhere })
      );
      expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    });
  });

  it.each([
    ['today', '2026-12-30T08:00:00.000Z'],
    ['this-week', '2027-01-04T08:00:00.000Z'],
    ['upcoming', undefined]
  ])('filters events for the %s date range in the requested time zone', (dateRange, endAt) => {
    const now = new Date('2026-12-29T16:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);

    try {
      const findMany = vi.spyOn(prisma.event, 'findMany').mockResolvedValue([]);
      const response = createResponse();
      const startAt = endAt
        ? { gte: now, lt: new Date(endAt) }
        : { gte: now };

      eventsController.getEvents({
        query: {
          dateRange: dateRange,
          timeZone: 'America/Los_Angeles'
        }
      }, response, vi.fn());

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { startAt: startAt } })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns event attendee count and anonymous RSVP state', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      title: 'Community meetup',
      _count: { attendees: 4 }
    });
    const response = createResponse();

    eventsController.getEvent({
      params: { eventId: 'event-1' }
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(response.json).toHaveBeenCalledWith({
        message: 'Event fetched',
        event: {
          id: 'event-1',
          title: 'Community meetup',
          attendeeCount: 4,
          isAttending: false
        }
      });
    });
    expect(prisma.event.findUnique).toHaveBeenCalledWith({
      where: { id: 'event-1' },
      include: { _count: { select: { attendees: true } } }
    });
  });

  it('returns signed-in users their RSVP state without exposing attendee records', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      title: 'Community meetup',
      _count: { attendees: 4 },
      attendees: [{ userId: 'user-1' }]
    });
    const response = createResponse();

    eventsController.getEvent({
      params: { eventId: 'event-1' },
      userId: 'user-1'
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(response.json).toHaveBeenCalledWith({
        message: 'Event fetched',
        event: {
          id: 'event-1',
          title: 'Community meetup',
          attendeeCount: 4,
          isAttending: true
        }
      });
    });
    expect(prisma.event.findUnique).toHaveBeenCalledWith({
      where: { id: 'event-1' },
      include: {
        _count: { select: { attendees: true } },
        attendees: {
          where: { userId: 'user-1' },
          select: { userId: true }
        }
      }
    });
  });

  it('creates an idempotent RSVP and returns the attendee count', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({ id: 'event-1' });
    vi.spyOn(prisma.eventAttendee, 'upsert').mockResolvedValue({
      eventId: 'event-1',
      userId: 'user-1'
    });
    vi.spyOn(prisma.eventAttendee, 'count').mockResolvedValue(1);
    const emitRsvpChange = vi.spyOn(socket, 'emitRsvpChange');
    const firstResponse = createResponse();
    const secondResponse = createResponse();
    const request = {
      params: { eventId: 'event-1' },
      userId: 'user-1'
    };

    eventsController.createEventRsvp(request, firstResponse, vi.fn());
    await vi.waitFor(() => {
      expect(firstResponse.status).toHaveBeenCalledWith(200);
    });

    eventsController.createEventRsvp(request, secondResponse, vi.fn());

    await vi.waitFor(() => {
      expect(secondResponse.json).toHaveBeenCalledWith({
        message: 'event RSVP saved successfully',
        rsvp: { isAttending: true, attendeeCount: 1 }
      });
    });
    expect(prisma.eventAttendee.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.eventAttendee.upsert).toHaveBeenCalledWith({
      where: { eventId_userId: { eventId: 'event-1', userId: 'user-1' } },
      create: { eventId: 'event-1', userId: 'user-1' },
      update: {}
    });
    expect(emitRsvpChange).toHaveBeenCalledWith('event-1', 1);
  });

  it('removes only the authenticated user RSVP', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({ id: 'event-1' });
    vi.spyOn(prisma.eventAttendee, 'deleteMany').mockResolvedValue({ count: 1 });
    vi.spyOn(prisma.eventAttendee, 'count').mockResolvedValue(0);
    const emitRsvpChange = vi.spyOn(socket, 'emitRsvpChange');
    const response = createResponse();

    eventsController.deleteEventRsvp({
      params: { eventId: 'event-1' },
      userId: 'user-1'
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(response.json).toHaveBeenCalledWith({
        message: 'event RSVP removed successfully',
        rsvp: { isAttending: false, attendeeCount: 0 }
      });
    });
    expect(prisma.eventAttendee.deleteMany).toHaveBeenCalledWith({
      where: { eventId: 'event-1', userId: 'user-1' }
    });
    expect(emitRsvpChange).toHaveBeenCalledWith('event-1', 0);
  });

  it('requires authentication for both event RSVP routes', () => {
    const postRoute = eventRoutes.stack.find((layer) =>
      layer.route?.path === '/:eventId/rsvp' && layer.route.methods.post
    );
    const deleteRoute = eventRoutes.stack.find((layer) =>
      layer.route?.path === '/:eventId/rsvp' && layer.route.methods.delete
    );

    expect(postRoute.route.stack[0].handle).toBe(isAuth);
    expect(deleteRoute.route.stack[0].handle).toBe(isAuth);
  });

  it('returns 404 without changing RSVPs when the event does not exist', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.eventAttendee, 'upsert');
    vi.spyOn(prisma.eventAttendee, 'deleteMany');
    const createNext = vi.fn();
    const deleteNext = vi.fn();

    eventsController.createEventRsvp({
      params: { eventId: 'missing-event' },
      userId: 'user-1'
    }, createResponse(), createNext);
    eventsController.deleteEventRsvp({
      params: { eventId: 'missing-event' },
      userId: 'user-1'
    }, createResponse(), deleteNext);

    await vi.waitFor(() => {
      expect(createNext).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 404 })
      );
      expect(deleteNext).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 404 })
      );
    });
    expect(prisma.eventAttendee.upsert).not.toHaveBeenCalled();
    expect(prisma.eventAttendee.deleteMany).not.toHaveBeenCalled();
  });

  it('creates an event for the authenticated user', async () => {
    vi.spyOn(prisma.event, 'create').mockResolvedValue({ id: 'event-1' });
    const response = createResponse();

    eventsController.createEvent({
      userId: 'user-1',
      body: {
        title: 'Community meetup',
        description: 'Meet the community',
        category: 'community',
        startAt: '2026-12-27T10:00:00.000Z',
        endAt: '2026-12-27T12:00:00.000Z',
        timeZone: 'UTC',
        venueType: 'physical',
        venue: 'Community Hall'
      }
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(prisma.event.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            creatorId: 'user-1',
            category: 'community'
          })
        })
      );
      expect(response.status).toHaveBeenCalledWith(201);
    });
  });

  it('saves an uploaded poster URL on event creation', async () => {
    vi.spyOn(prisma.event, 'create').mockResolvedValue({
      id: 'event-1',
      posterUrl: '/uploads/events/poster-1.png'
    });
    const request = {
      userId: 'user-1',
      file: { filename: 'poster-1.png' },
      body: {
        title: 'Community meetup',
        description: 'Meet the community',
        startAt: '2026-12-27T10:00:00.000Z',
        endAt: '2026-12-27T12:00:00.000Z',
        timeZone: 'UTC',
        venueType: 'physical',
        venue: 'Community Hall'
      }
    };

    eventsController.createEvent(request, createResponse(), vi.fn());

    await vi.waitFor(() => {
      expect(prisma.event.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            posterUrl: '/uploads/events/poster-1.png'
          })
        })
      );
      expect(request.posterPersisted).toBe(true);
    });
  });

  it('stores a valid multipart poster in the configured upload directory', async () => {
    const boundary = 'event-poster-test';
    const imageHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const requestBody = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="poster"; filename="poster.png"\r\nContent-Type: image/png\r\n\r\n`
      ),
      imageHeader,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);
    const request = new PassThrough();
    request.headers = {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'content-length': String(requestBody.length)
    };
    request.method = 'POST';
    request.body = {};

    const uploadedFile = await new Promise((resolve, reject) => {
      uploadPoster(request, {}, (error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(request.file);
      });
      request.end(requestBody);
    });

    expect(uploadedFile.destination).toBe(poster.uploadDirectory);
    expect(uploadedFile.filename).toMatch(/^[0-9a-f-]+\.png$/);

    await fs.promises.unlink(uploadedFile.path);
  });

  it('blocks unauthorized event updates and deletes', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      creatorId: 'owner-1'
    });
    vi.spyOn(prisma.event, 'update').mockResolvedValue({ id: 'event-1' });
    vi.spyOn(prisma.event, 'delete').mockResolvedValue({ id: 'event-1' });
    const updateNext = vi.fn();
    const deleteNext = vi.fn();

    eventsController.updateEvent({
      params: { eventId: 'event-1' },
      userId: 'other-user',
      body: {}
    }, createResponse(), updateNext);

    eventsController.deleteEvent({
      params: { eventId: 'event-1' },
      userId: 'other-user'
    }, createResponse(), deleteNext);

    await vi.waitFor(() => {
      expect(updateNext).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 403 })
      );
      expect(deleteNext).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 403 })
      );
    });
    expect(prisma.event.update).not.toHaveBeenCalled();
    expect(prisma.event.delete).not.toHaveBeenCalled();
  });

  it('updates and deletes events owned by the user', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      creatorId: 'user-1'
    });
    vi.spyOn(prisma.event, 'update').mockResolvedValue({ id: 'event-1' });
    vi.spyOn(prisma.event, 'delete').mockResolvedValue({ id: 'event-1' });
    const updateResponse = createResponse();
    const deleteResponse = createResponse();

    eventsController.updateEvent({
      params: { eventId: 'event-1' },
      userId: 'user-1',
      body: {
        title: 'Updated meetup',
        description: 'Updated description',
        category: 'arts',
        startAt: '2026-12-27T10:00:00.000Z',
        endAt: '2026-12-27T12:00:00.000Z',
        timeZone: 'UTC',
        venueType: 'physical',
        venue: 'Community Hall'
      }
    }, updateResponse, vi.fn());

    eventsController.deleteEvent({
      params: { eventId: 'event-1' },
      userId: 'user-1'
    }, deleteResponse, vi.fn());

    await vi.waitFor(() => {
      expect(prisma.event.update).toHaveBeenCalledOnce();
      expect(prisma.event.delete).toHaveBeenCalledOnce();
      expect(updateResponse.status).toHaveBeenCalledWith(200);
      expect(deleteResponse.status).toHaveBeenCalledWith(200);
    });
  });

  it('replaces an event poster and removes the previous file', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      creatorId: 'user-1',
      posterUrl: '/uploads/events/old-poster.png'
    });
    vi.spyOn(prisma.event, 'update').mockResolvedValue({
      id: 'event-1',
      posterUrl: '/uploads/events/new-poster.png'
    });
    const unlink = vi.spyOn(fs.promises, 'unlink').mockResolvedValue();
    const request = {
      params: { eventId: 'event-1' },
      userId: 'user-1',
      file: { filename: 'new-poster.png' },
      body: {
        title: 'Updated meetup',
        description: 'Updated description',
        startAt: '2026-12-27T10:00:00.000Z',
        endAt: '2026-12-27T12:00:00.000Z',
        timeZone: 'UTC',
        venueType: 'physical',
        venue: 'Community Hall'
      }
    };

    eventsController.updateEvent(request, createResponse(), vi.fn());

    await vi.waitFor(() => {
      expect(prisma.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            posterUrl: '/uploads/events/new-poster.png'
          })
        })
      );
      expect(unlink).toHaveBeenCalledWith(
        path.join(poster.uploadDirectory, 'old-poster.png')
      );
      expect(request.posterPersisted).toBe(true);
    });
  });

  it('removes an existing poster when requested during event update', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      creatorId: 'user-1',
      posterUrl: '/uploads/events/current-poster.png'
    });
    vi.spyOn(prisma.event, 'update').mockResolvedValue({
      id: 'event-1',
      posterUrl: null
    });
    const unlink = vi.spyOn(fs.promises, 'unlink').mockResolvedValue();
    const response = createResponse();

    eventsController.updateEvent({
      params: { eventId: 'event-1' },
      userId: 'user-1',
      body: {
        title: 'Updated meetup',
        description: 'Updated description',
        startAt: '2026-12-27T10:00:00.000Z',
        endAt: '2026-12-27T12:00:00.000Z',
        timeZone: 'UTC',
        venueType: 'physical',
        venue: 'Community Hall',
        removePoster: 'true'
      }
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(prisma.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ posterUrl: null })
        })
      );
      expect(unlink).toHaveBeenCalledWith(
        path.join(poster.uploadDirectory, 'current-poster.png')
      );
      expect(response.status).toHaveBeenCalledWith(200);
    });
  });

  it('removes the event poster when deleting its event', async () => {
    vi.spyOn(prisma.event, 'findUnique').mockResolvedValue({
      id: 'event-1',
      creatorId: 'user-1',
      posterUrl: '/uploads/events/deleted-poster.webp'
    });
    vi.spyOn(prisma.event, 'delete').mockResolvedValue({ id: 'event-1' });
    const unlink = vi.spyOn(fs.promises, 'unlink').mockResolvedValue();
    const response = createResponse();

    eventsController.deleteEvent({
      params: { eventId: 'event-1' },
      userId: 'user-1'
    }, response, vi.fn());

    await vi.waitFor(() => {
      expect(unlink).toHaveBeenCalledWith(
        path.join(poster.uploadDirectory, 'deleted-poster.webp')
      );
      expect(response.status).toHaveBeenCalledWith(200);
    });
  });
});
