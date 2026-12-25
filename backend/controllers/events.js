const { randomUUID } = require('crypto');
const { validationResult } = require('express-validator');

const events = [];

exports.getEvents = (req, res) => {
  res.status(200).json({
    message: 'fetched events successfully',
    events: events
  });
};

exports.createEvent = (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const error = new Error('Validation failed, entered data is incorrect');
    error.statusCode = 422;
    error.data = errors.array();
    throw error;
  }

  const event = {
    id: randomUUID(),
    title: req.body.title,
    description: req.body.description,
    startAt: new Date(req.body.startAt).toISOString(),
    endAt: new Date(req.body.endAt).toISOString(),
    timeZone: req.body.timeZone,
    venueType: req.body.venueType,
    venue: req.body.venue,
    createdAt: new Date().toISOString()
  };

  events.push(event);

  res.status(201).json({
    message: 'event created successfully',
    event: event
  });
};

exports.getEvent = (req, res) => {
  const event = events.find((event) => event.id === req.params.eventId);

  if (!event) {
    const error = new Error('Could not find event');
    error.statusCode = 404;
    throw error;
  }

  res.status(200).json({
    message: 'Event fetched',
    event: event
  });
};
