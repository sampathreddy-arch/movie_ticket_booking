const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validationMiddleware');
const { registerValidator, loginValidator } = require('../middleware/validators');
const { register, login, logout, getMe } = require('../controllers/authController');

const router = express.Router();

router.post('/register', registerValidator, handleValidationErrors, register);
router.post('/login', loginValidator, handleValidationErrors, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

module.exports = router;
