const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/adminMiddleware');
const { handleValidationErrors } = require('../middleware/validationMiddleware');
const { listQueryValidator } = require('../middleware/validators');
const { listUsers } = require('../controllers/userController');
const { getAdminBookings } = require('../controllers/bookingController');
const { getDashboard, getAdminReports } = require('../controllers/adminController');

const router = express.Router();

// Every administrator endpoint is protected and role checked. Guests => 401,
// authenticated normal users => 403.
router.use(protect, requireAdmin);

router.get('/dashboard', getDashboard);
router.get('/reports', getAdminReports);
router.get('/users', listQueryValidator, handleValidationErrors, listUsers);
router.get('/bookings', listQueryValidator, handleValidationErrors, getAdminBookings);

module.exports = router;
