const { validationResult } = require('express-validator');

const prisma = require('../util/prisma');
const socket = require('../socket');
const { getPosterUrl, removePoster } = require('../util/poster');

function getZonedDateParts(date, timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  })
    .formatToParts(date)
    .reduce((parts, item) => {
      if (item.type !== 'literal') {
        parts[item.type] = Number(item.value);
      }
      return parts;
    }, {});
}

function getUtcTimeForZonedMidnight(date, timeZone) {
  const localTime = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
  let timestamp = localTime;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = getZonedDateParts(new Date(timestamp), timeZone);
    const representedTime = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    timestamp = localTime - (representedTime - timestamp);
  }

  return new Date(timestamp);
}

function getDateRangeFilter(dateRange, timeZone, now) {
  if (!dateRange) {
    return {};
  }

  if (dateRange === 'upcoming') {
    return { startAt: { gte: now } };
  }

  const localParts = getZonedDateParts(now, timeZone);
  const endDate = new Date(Date.UTC(
    localParts.year,
    localParts.month - 1,
    localParts.day + (dateRange === 'today' ? 1 : 0)
  ));

  if (dateRange === 'this-week') {
    const currentLocalDate = new Date(Date.UTC(
      localParts.year,
      localParts.month - 1,
      localParts.day
    ));
    const daysUntilNextMonday = (8 - currentLocalDate.getUTCDay()) % 7 || 7;
    endDate.setUTCDate(endDate.getUTCDate() + daysUntilNextMonday);
  }

  return {
    startAt: {
      gte: now,
      lt: getUtcTimeForZonedMidnight(endDate, timeZone)
    }
  };
}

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
  const category = req.query.category;
  const search = req.query.search?.trim();
  const dateRange = req.query.dateRange;
  const timeZone = req.query.timeZone ?? 'UTC';
  const sort = req.query.sort ?? 'soonest';
  const dateFilter = getDateRangeFilter(dateRange, timeZone, new Date());
  const orderBy = sort === 'newest'
    ? [{ createdAt: 'desc' }, { id: 'asc' }]
    : sort === 'popular'
      ? [{ attendees: { _count: 'desc' } }, { startAt: 'asc' }, { id: 'asc' }]
      : [{ startAt: 'asc' }, { id: 'asc' }];
  const where = {
    ...(venueType ? { venueType: venueType } : {}),
    ...(category ? { category: category } : {}),
    ...dateFilter,
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
            { venue: { contains: search, mode: 'insensitive' } }
          ]
        }
      : {})
  };

  Promise.all([
    prisma.event.findMany({
      where: where,
      orderBy: orderBy,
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
        category: req.body.category,
        startAt: new Date(req.body.startAt),
        endAt: new Date(req.body.endAt),
        timeZone: req.body.timeZone,
        venueType: req.body.venueType,
        venue: req.body.venue,
        posterUrl: getPosterUrl(req.file),
        creatorId: req.userId
      }
    })
    .then((event) => {
      req.posterPersisted = true;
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
  const include = {
    _count: {
      select: { attendees: true }
    }
  };

  if (req.userId) {
    include.attendees = {
      where: { userId: req.userId },
      select: { userId: true }
    };
  }

  prisma.event
    .findUnique({
      where: { id: req.params.eventId },
      include: include
    })
    .then((event) => {
      if (!event) {
        const error = new Error('Could not find event');
        error.statusCode = 404;
        throw error;
      }

      const { _count, attendees = [], ...eventData } = event;
      res.status(200).json({
        message: 'Event fetched',
        event: {
          ...eventData,
          attendeeCount: _count.attendees,
          isAttending: attendees.length > 0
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

exports.createEventRsvp = (req, res, next) => {
  const eventId = req.params.eventId;

  prisma.event
    .findUnique({ where: { id: eventId } })
    .then((event) => {
      if (!event) {
        const error = new Error('Could not find event');
        error.statusCode = 404;
        throw error;
      }

      return prisma.eventAttendee.upsert({
        where: {
          eventId_userId: {
            eventId: eventId,
            userId: req.userId
          }
        },
        create: {
          eventId: eventId,
          userId: req.userId
        },
        update: {}
      });
    })
    .then(() => prisma.eventAttendee.count({ where: { eventId: eventId } }))
    .then((attendeeCount) => {
      socket.emitRsvpChange(eventId, attendeeCount);
      res.status(200).json({
        message: 'event RSVP saved successfully',
        rsvp: {
          isAttending: true,
          attendeeCount: attendeeCount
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

exports.deleteEventRsvp = (req, res, next) => {
  const eventId = req.params.eventId;

  prisma.event
    .findUnique({ where: { id: eventId } })
    .then((event) => {
      if (!event) {
        const error = new Error('Could not find event');
        error.statusCode = 404;
        throw error;
      }

      return prisma.eventAttendee.deleteMany({
        where: {
          eventId: eventId,
          userId: req.userId
        }
      });
    })
    .then(() => prisma.eventAttendee.count({ where: { eventId: eventId } }))
    .then((attendeeCount) => {
      socket.emitRsvpChange(eventId, attendeeCount);
      res.status(200).json({
        message: 'event RSVP removed successfully',
        rsvp: {
          isAttending: false,
          attendeeCount: attendeeCount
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

      const posterUrl = req.file
        ? getPosterUrl(req.file)
        : req.body.removePoster === 'true'
          ? null
          : event.posterUrl;

      return prisma.event.update({
        where: { id: req.params.eventId },
        data: {
          title: req.body.title,
          description: req.body.description,
          category: req.body.category,
          startAt: new Date(req.body.startAt),
          endAt: new Date(req.body.endAt),
          timeZone: req.body.timeZone,
          venueType: req.body.venueType,
          venue: req.body.venue,
          posterUrl: posterUrl
        }
      }).then((updatedEvent) => {
        req.posterPersisted = true;

        if (event.posterUrl && event.posterUrl !== posterUrl) {
          return removePoster(event.posterUrl).then(() => updatedEvent);
        }

        return updatedEvent;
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

      return prisma.event.delete({ where: { id: req.params.eventId } })
        .then((deletedEvent) => {
          socket.emitEventChange('deleted', deletedEvent);
          return removePoster(event.posterUrl).then(() => deletedEvent);
        });
    })
    .then(() => {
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
