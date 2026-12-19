const express = require('express');
const router = express.Router();
const {
  login,
  getMe,
  refreshToken,
} = require('../controllers/authController');
const { authRateLimiter } = require('../middleware/rateLimiter');

router.post('/login', authRateLimiter, login);
router.get('/me', getMe);
router.post('/refresh', refreshToken);

module.exports = router;

