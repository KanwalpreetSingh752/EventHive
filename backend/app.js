require('dotenv').config();

const express = require('express');
const cors = require('cors');
const eventRoutes = require('./routes/events');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const prisma = require('./util/prisma');
const socket = require('./socket');
const { uploadDirectory } = require('./util/poster');

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be configured before starting the API');
}

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be configured before starting the API');
}

const app = express();

app.use(express.json({ limit: '1mb' }));

const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400
}));

app.use('/uploads/events', express.static(uploadDirectory, {
  fallthrough: false,
  index: false
}));

app.use('/api/health', healthRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/auth', authRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const errorStatus = error.statusCode ?? error.status;
  const statusCode =
    Number.isInteger(errorStatus) && errorStatus >= 400 && errorStatus < 600
      ? errorStatus
      : 500;

  if (statusCode >= 500) {
    console.error(error);
  }

  const message =
    statusCode >= 500
      ? 'Internal server error'
      : statusCode === 400
        ? 'Invalid request body'
        : error.message;

  res.status(statusCode).json({ message, data: error.data });
});

function startServer() {
  prisma
    .$connect()
    .then(() => {
      const server = app.listen(port, () => {
        socket.init(server);
        console.log(`EventHive API listening on port ${server.address().port}`);
      });
    })
    .catch((error) => {
      console.error('Failed to connect to PostgreSQL:', error.message);
      process.exitCode = 1;
    });
}

if (require.main === module) {
  startServer();
}

module.exports = app;