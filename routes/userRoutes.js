const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/adminMiddleware');
const { handleValidationErrors } = require('../middleware/validationMiddleware');
const { updateUserValidator, listQueryValidator } = require('../middleware/validators');
const {
  listUsers,
  getUser,
  updateUser,
  deleteUser
} = require('../controllers/userController');

const router = express.Router();

// Y. Navadeep - only administrators can enumerate accounts.
router.get('/', protect, requireAdmin, listQueryValidator, handleValidationErrors, listUsers);
router.get('/:id', protect, getUser);
router.put('/:id', protect, updateUserValidator, handleValidationErrors, updateUser);
router.delete('/:id', protect, deleteUser);

module.exports = router;
