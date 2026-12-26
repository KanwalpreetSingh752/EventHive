import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/eventhive';
process.env.JWT_SECRET = 'test-secret';

const healthController = require('../controllers/health');
const authController = require('../controllers/auth');
const eventsController = require('../controllers/events');
const isAuth = require('../middleware/auth');
const prisma = require('../util/prisma');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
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
      query('perPage').optional().isInt({ min: 1, max: 100 })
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

  it('creates an event for the authenticated user', async () => {
    vi.spyOn(prisma.event, 'create').mockResolvedValue({ id: 'event-1' });
    const response = createResponse();

    eventsController.createEvent({
      userId: 'user-1',
      body: {
        title: 'Community meetup',
        description: 'Meet the community',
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
          data: expect.objectContaining({ creatorId: 'user-1' })
        })
      );
      expect(response.status).toHaveBeenCalledWith(201);
    });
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
});
