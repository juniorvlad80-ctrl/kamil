const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { userValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');

// Public routes
router.post('/register', userValidators.register, asyncHandler(authController.register));
router.post('/login', userValidators.login, asyncHandler(authController.login));
router.post('/refresh', asyncHandler(authController.refreshToken));

// Protected routes
router.post('/logout', authenticate, asyncHandler(authController.logout));
router.get('/profile', authenticate, asyncHandler(authController.getProfile));
router.put('/profile', authenticate, userValidators.updateProfile, asyncHandler(authController.updateProfile));

module.exports = router;
