const { body, param, query } = require('express-validator');
const { normalizeSeatList } = require('../utils/seats');

const NAME = body('name')
  .trim()
  .isLength({ min: 2, max: 80 })
  .withMessage('Name must be between 2 and 80 characters.')
  .customSanitizer((v) => String(v).replace(/<[^>]*>/g, ''));

const EMAIL = body('email')
  .trim()
  .isEmail()
  .withMessage('Enter a valid email address.')
  .isLength({ max: 254 })
  .normalizeEmail();

const PASSWORD = body('password')
  .isString()
  .isLength({ min: 8, max: 72 })
  .withMessage('Password must be 8-72 characters.')
  .matches(/[a-z]/)
  .withMessage('Password must contain a lowercase letter.')
  .matches(/[A-Z]/)
  .withMessage('Password must contain an uppercase letter.')
  .matches(/\d/)
  .withMessage('Password must contain a number.');

const PHONE = body('phone')
  .optional({ values: 'falsy' })
  .trim()
  .matches(/^[+\d][\d\s\-()]{6,19}$/)
  .withMessage('Enter a valid phone number.');

const MONGO_ID = (field, location = 'param') => {
  const chain = location === 'param' ? param(field) : body(field);
  return chain.isMongoId().withMessage(`Invalid ${field}.`);
};

const registerValidator = [NAME, EMAIL, PASSWORD, PHONE];

const loginValidator = [
  body('email').trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required.')
];

const updateUserValidator = [
  param('id').isMongoId().withMessage('Invalid user ID.'),
  body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2-80 characters.'),
  body('email').optional().trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
  body('phone').optional().trim().isLength({ max: 20 }).withMessage('Phone number is too long.'),
  body('password')
    .optional()
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8-72 characters.')
    .matches(/[a-z]/)
    .withMessage('Password must contain a lowercase letter.')
    .matches(/[A-Z]/)
    .withMessage('Password must contain an uppercase letter.')
    .matches(/\d/)
    .withMessage('Password must contain a number.'),
  body('currentPassword').optional().isString().withMessage('Current password must be text.'),
  // Role is intentionally not accepted, even from an administrator request.
  body('role').not().exists().withMessage('Changing account roles through this endpoint is not allowed.')
];

const showSeatLayoutValidator = [
  body('seatLayout').isObject().withMessage('Seat layout is required.'),
  body('seatLayout.rows')
    .isInt({ min: 1, max: 26 })
    .withMessage('Layout rows must be between 1 and 26.')
    .toInt(),
  body('seatLayout.seatsPerRow')
    .isInt({ min: 1, max: 30 })
    .withMessage('Seats per row must be between 1 and 30.')
    .toInt(),
  body('seatLayout.aisleAfter')
    .optional()
    .isInt({ min: 0, max: 30 })
    .withMessage('Aisle position is invalid.')
    .toInt(),
  body('seatLayout.unavailableSeats')
    .optional()
    .isArray()
    .withMessage('Unavailable seats must be an array.')
];

const showFieldsValidator = [
  body('movieName').trim().isLength({ min: 1, max: 150 }).withMessage('Movie name is required (max 150).'),
  body('description').trim().isLength({ min: 10, max: 3000 }).withMessage('Description must be 10-3000 characters.'),
  body('posterUrl').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  body('genre').trim().isLength({ min: 1, max: 80 }).withMessage('Genre is required.'),
  body('language').trim().isLength({ min: 1, max: 50 }).withMessage('Language is required.'),
  body('duration').isInt({ min: 1, max: 600 }).withMessage('Duration must be 1-600 minutes.').toInt(),
  body('theatreName').trim().isLength({ min: 1, max: 120 }).withMessage('Theatre name is required.'),
  body('screenNumber').trim().isLength({ min: 1, max: 20 }).withMessage('Screen number is required.'),
  body('showTime')
    .isISO8601()
    .withMessage('Show time must be a valid ISO date.')
    .custom((value) => {
      if (new Date(value).getTime() <= Date.now()) {
        throw new Error('Show time must be in the future.');
      }
      return true;
    }),
  body('ticketPrice')
    .isFloat({ min: 1, max: 100000 })
    .withMessage('Ticket price must be between 1 and 100000.')
    .toFloat(),
  ...showSeatLayoutValidator
];

const createShowValidator = [...showFieldsValidator];

const updateShowValidator = [
  param('id').isMongoId().withMessage('Invalid show ID.'),
  body('movieName').optional().trim().isLength({ min: 1, max: 150 }),
  body('description').optional().trim().isLength({ min: 10, max: 3000 }),
  body('posterUrl').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  body('genre').optional().trim().isLength({ min: 1, max: 80 }),
  body('language').optional().trim().isLength({ min: 1, max: 50 }),
  body('duration').optional().isInt({ min: 1, max: 600 }).toInt(),
  body('theatreName').optional().trim().isLength({ min: 1, max: 120 }),
  body('screenNumber').optional().trim().isLength({ min: 1, max: 20 }),
  body('showTime')
    .optional()
    .isISO8601()
    .withMessage('Show time must be a valid ISO date.')
    .custom((value) => {
      if (new Date(value).getTime() <= Date.now()) {
        throw new Error('Show time must be in the future.');
      }
      return true;
    }),
  body('ticketPrice').optional().isFloat({ min: 1, max: 100000 }).toFloat(),
  body('status').optional().isIn(['scheduled', 'cancelled', 'completed']).withMessage('Invalid show status.'),
  body('seatLayout').optional().isObject(),
  body('seatLayout.rows').optional().isInt({ min: 1, max: 26 }).toInt(),
  body('seatLayout.seatsPerRow').optional().isInt({ min: 1, max: 30 }).toInt(),
  body('seatLayout.aisleAfter').optional().isInt({ min: 0, max: 30 }).toInt(),
  body('seatLayout.unavailableSeats').optional().isArray()
];

const showIdValidator = [param('id').isMongoId().withMessage('Invalid show ID.')];

const createBookingValidator = [
  body('showId').isMongoId().withMessage('A valid show is required.'),
  body('seatNumbers')
    .isArray({ min: 1, max: 10 })
    .withMessage('Select between 1 and 10 seats.'),
  body('seatNumbers.*')
    .isString()
    .matches(/^[A-Za-z][1-9]\d?$/)
    .withMessage('Seat labels must look like A1 or B12.'),
  body('seatNumbers').custom((seats) => {
    const normalized = normalizeSeatList(seats);
    if (normalized.length !== seats.length) {
      throw new Error('Duplicate seats are not allowed in one booking.');
    }
    return true;
  })
];

const bookingIdValidator = [
  param('id')
    .trim()
    .isLength({ min: 3, max: 80 })
    .matches(/^[A-Za-z0-9-]+$/)
    .withMessage('Invalid booking ID.')
];

const listQueryValidator = [
  query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional().trim().isLength({ max: 150 }),
  query('role').optional().isIn(['user', 'admin', 'all']),
  query('status').optional().isIn(['active', 'cancelled', 'all']),
  query('includePast').optional().isIn(['true', 'false'])
];

const showListQueryValidator = [
  query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional().trim().isLength({ max: 150 }),
  query('genre').optional().trim().isLength({ max: 80 }),
  query('language').optional().trim().isLength({ max: 50 }),
  query('status').optional().isIn(['scheduled', 'cancelled', 'completed']),
  query('includePast').optional().isIn(['true', 'false'])
];

module.exports = {
  registerValidator,
  loginValidator,
  updateUserValidator,
  createShowValidator,
  updateShowValidator,
  showIdValidator,
  createBookingValidator,
  bookingIdValidator,
  listQueryValidator,
  showListQueryValidator
};
