const express = require('express');
const eventRoutes = require('./routes/events');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');

const app = express();

app.use(express.json({ limit: '1mb' }));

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

module.exports = app;