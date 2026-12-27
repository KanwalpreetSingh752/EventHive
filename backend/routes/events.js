const express = require('express');
const { body, query } = require('express-validator');

const eventsController = require('../controllers/events');
const isAuth = require('../middleware/auth');
const optionalAuth = require('../middleware/optional-auth');
const uploadPoster = require('../middleware/upload-poster');
const { getPosterUrl, removePoster } = require('../util/poster');

const router = express.Router();

const eventValidation = [
  body('title')
    .isString()
    .withMessage('Title must be a string')
    .bail()
    .trim()
    .isLength({ min: 5 })
    .withMessage('Title must be at least 5 characters'),
  body('description')
    .isString()
    .withMessage('Description must be a string')
    .bail()
    .trim()
    .isLength({ min: 5 })
    .withMessage('Description must be at least 5 characters'),
  body('category')
    .isIn(['music', 'technology', 'sports', 'education', 'community', 'arts'])
    .withMessage('Category must be music, technology, sports, education, community, or arts'),
  body('startAt')
    .isISO8601({ strict: true })
    .withMessage('Start time must be a valid ISO 8601 date')
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    .withMessage('Start time must include a timezone offset'),
  body('endAt')
    .isISO8601({ strict: true })
    .withMessage('End time must be a valid ISO 8601 date')
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    .withMessage('End time must include a timezone offset')
    .bail()
    .custom((value, { req }) => new Date(value) > new Date(req.body.startAt))
    .withMessage('End time must be after start time'),
  body('timeZone')
    .isString()
    .withMessage('Time zone must be a string')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Time zone is required')
    .bail()
    .custom((value) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return true;
      } catch (error) {
        if (error instanceof RangeError) {
          return false;
        }
        throw error;
      }
    })
    .withMessage('Time zone must be a valid IANA time zone'),
  body('venueType')
    .isIn(['physical', 'online'])
    .withMessage('Venue type must be physical or online'),
  body('venue')
    .isString()
    .withMessage('Venue must be a string')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Venue is required')
    .bail()
    .custom((value, { req }) => {
      if (req.body.venueType !== 'online') {
        return true;
      }

      if (!URL.canParse(value)) {
        return false;
      }

      const venueUrl = new URL(value);
      return venueUrl.protocol === 'https:' && Boolean(venueUrl.hostname);
    })
    .withMessage('Online event venue must be a valid HTTPS URL'),
  body('removePoster')
    .optional()
    .isBoolean()
    .withMessage('Remove poster must be a boolean')
];

router.get(
  '/',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),
    query('perPage')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Per page must be an integer from 1 to 100'),
    query('venueType')
      .optional()
      .isIn(['physical', 'online'])
      .withMessage('Venue type must be physical or online'),
    query('category')
      .optional()
      .isIn(['music', 'technology', 'sports', 'education', 'community', 'arts'])
      .withMessage('Category must be music, technology, sports, education, community, or arts'),
    query('search')
      .optional()
      .isString()
      .withMessage('Search must be a string')
      .bail()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Search must contain between 1 and 100 characters'),
    query('dateRange')
      .optional()
      .isIn(['today', 'this-week', 'upcoming'])
      .withMessage('Date range must be today, this-week, or upcoming'),
    query('timeZone')
      .optional()
      .isString()
      .withMessage('Time zone must be a string')
      .bail()
      .trim()
      .notEmpty()
      .withMessage('Time zone cannot be empty')
      .bail()
      .custom((value) => {
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: value });
          return true;
        } catch (error) {
          if (error instanceof RangeError) {
            return false;
          }
          throw error;
        }
      })
      .withMessage('Time zone must be a valid IANA time zone'),
    query('sort')
      .optional()
      .isIn(['soonest', 'newest', 'popular'])
      .withMessage('Sort must be soonest, newest, or popular')
  ],
  eventsController.getEvents
);

router.post('/', isAuth, uploadPoster, eventValidation, eventsController.createEvent);

router.post('/:eventId/rsvp', isAuth, eventsController.createEventRsvp);
router.delete('/:eventId/rsvp', isAuth, eventsController.deleteEventRsvp);

router.get('/:eventId', optionalAuth, eventsController.getEvent);
router.put('/:eventId', isAuth, uploadPoster, eventValidation, eventsController.updateEvent);
router.delete('/:eventId', isAuth, eventsController.deleteEvent);

router.use((error, req, res, next) => {
  if (!req.file || req.posterPersisted) {
    next(error);
    return;
  }

  removePoster(getPosterUrl(req.file))
    .then(() => next(error))
    .catch(next);
});

module.exports = router;
