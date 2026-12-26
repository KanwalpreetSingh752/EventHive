const { Server } = require('socket.io');

let io;

exports.init = (server) => {
  const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST']
    }
  });

  return io;
};

exports.emitEventChange = (action, event) => {
  if (!io) {
    return;
  }

  io.emit('events:changed', { action, event });
};

exports.emitRsvpChange = (eventId, attendeeCount) => {
  if (!io) {
    return;
  }

  io.emit('events:rsvp-changed', { eventId, attendeeCount });
};
