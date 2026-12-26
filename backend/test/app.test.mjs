import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/eventhive';
process.env.JWT_SECRET = 'test-secret';

const healthController = require('../controllers/health');
const isAuth = require('../middleware/auth');

function createResponse() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis()
  };
}

describe('EventHive API', () => {
  beforeEach(() => {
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
});
