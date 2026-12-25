const { validationResult } = require('express-validator');

const prisma = require('../util/prisma');

exports.getEvents = (req, res, next) => {
  prisma.event
    .findMany({ orderBy: { startAt: 'asc' } })
    .then((events) => {
      res.status(200).json({
        message: 'fetched events successfully',
        events: events
      });
    })
    .catch((err) => {
      if (!err.statusCode) {
        err.statusCode = 500;
      }
      next(err);
    });
};

exports.createEvent = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const error = new Error('Validation failed, entered data is incorrect');
    error.statusCode = 422;
    error.data = errors.array();
    throw error;
  }

  prisma.event
    .create({
      data: {
        title: req.body.title,
        description: req.body.description,
        startAt: new Date(req.body.startAt),
        endAt: new Date(req.body.endAt),
        timeZone: req.body.timeZone,
        venueType: req.body.venueType,
        venue: req.body.venue
      }
    })
    .then((event) => {
      res.status(201).json({
        message: 'event created successfully',
        event: event
      });
    })
    .catch((err) => {
      if (!err.statusCode) {
        err.statusCode = 500;
      }
      next(err);
    });
};

exports.getEvent = (req, res, next) => {
  prisma.event
    .findUnique({ where: { id: req.params.eventId } })
    .then((event) => {
      if (!event) {
        const error = new Error('Could not find event');
        error.statusCode = 404;
        throw error;
      }
      res.status(200).json({ message: 'Event fetched', event: event });
    })
    .catch((err) => {
      if (!err.statusCode) {
        err.statusCode = 500;
      }
      next(err);
    });
};
