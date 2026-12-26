const { validationResult } = require('express-validator');

const prisma = require('../util/prisma');
const socket = require('../socket');

exports.getEvents = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const error = new Error('Invalid query parameters');
    error.statusCode = 422;
    error.data = errors.array();
    throw error;
  }

  const page = Number(req.query.page ?? 1);
  const perPage = Number(req.query.perPage ?? 10);
  const venueType = req.query.venueType;
  const where = venueType ? { venueType: venueType } : {};

  Promise.all([
    prisma.event.findMany({
      where: where,
      orderBy: { startAt: 'asc' },
      skip: (page - 1) * perPage,
      take: perPage
    }),
    prisma.event.count({ where: where })
  ])
    .then(([events, totalItems]) => {
      res.status(200).json({
        message: 'fetched events successfully',
        events: events,
        pagination: {
          page: page,
          perPage: perPage,
          totalItems: totalItems,
          totalPages: Math.ceil(totalItems / perPage)
        }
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
        venue: req.body.venue,
        creatorId: req.userId
      }
    })
    .then((event) => {
      socket.emitEventChange('created', event);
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

exports.updateEvent = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const error = new Error('Validation failed, entered data is incorrect');
    error.statusCode = 422;
    error.data = errors.array();
    throw error;
  }

  prisma.event
    .findUnique({ where: { id: req.params.eventId } })
    .then((event) => {
      if (!event) {
        const error = new Error('Could not find event');
        error.statusCode = 404;
        throw error;
      }

      if (event.creatorId !== req.userId) {
        const error = new Error('Not authorized to update this event');
        error.statusCode = 403;
        throw error;
      }

      return prisma.event.update({
        where: { id: req.params.eventId },
        data: {
          title: req.body.title,
          description: req.body.description,
          startAt: new Date(req.body.startAt),
          endAt: new Date(req.body.endAt),
          timeZone: req.body.timeZone,
          venueType: req.body.venueType,
          venue: req.body.venue
        }
      });
    })
    .then((event) => {
      socket.emitEventChange('updated', event);
      res.status(200).json({
        message: 'event updated successfully',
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

exports.deleteEvent = (req, res, next) => {
  prisma.event
    .findUnique({ where: { id: req.params.eventId } })
    .then((event) => {
      if (!event) {
        const error = new Error('Could not find event');
        error.statusCode = 404;
        throw error;
      }

      if (event.creatorId !== req.userId) {
        const error = new Error('Not authorized to delete this event');
        error.statusCode = 403;
        throw error;
      }

      return prisma.event.delete({ where: { id: req.params.eventId } });
    })
    .then((event) => {
      socket.emitEventChange('deleted', event);
      res.status(200).json({
        message: 'event deleted successfully'
      });
    })
    .catch((err) => {
      if (!err.statusCode) {
        err.statusCode = 500;
      }
      next(err);
    });
};
