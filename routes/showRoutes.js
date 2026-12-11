const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/adminMiddleware');
const { handleValidationErrors } = require('../middleware/validationMiddleware');
const {
  createShowValidator,
  updateShowValidator,
  showIdValidator,
  showListQueryValidator
} = require('../middleware/validators');
const {
  getShows,
  getShow,
  getShowSeats,
  createShow,
  updateShow,
  deleteShow
} = require('../controllers/showController');

const router = express.Router();

// Public browsing.
router.get('/', showListQueryValidator, handleValidationErrors, getShows);
router.get('/:id/seats', showIdValidator, handleValidationErrors, getShowSeats);
router.get('/:id', showIdValidator, handleValidationErrors, getShow);

/**
 * Access Rule (Y. Navadeep): CRUD demonstration routes are protected and every
 * modification is restricted to administrators. A normal user gets 403.
 */
router.post(
  '/',
  protect,
  requireAdmin,
  createShowValidator,
  handleValidationErrors,
  createShow
);
router.put(
  '/:id',
  protect,
  requireAdmin,
  updateShowValidator,
  handleValidationErrors,
  updateShow
);
router.delete('/:id', protect, requireAdmin, showIdValidator, handleValidationErrors, deleteShow);

module.exports = router;
