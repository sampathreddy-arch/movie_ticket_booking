const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validationMiddleware');
const {
  createBookingValidator,
  bookingIdValidator,
  listQueryValidator
} = require('../middleware/validators');
const {
  createBooking,
  getMyBookings,
  getBooking,
  cancelBooking
} = require('../controllers/bookingController');

const router = express.Router();

router.use(protect);

router.post('/', createBookingValidator, handleValidationErrors, createBooking);
router.get('/my', listQueryValidator, handleValidationErrors, getMyBookings);
router.get('/:id', bookingIdValidator, handleValidationErrors, getBooking);
router.patch('/:id/cancel', bookingIdValidator, handleValidationErrors, cancelBooking);

module.exports = router;
