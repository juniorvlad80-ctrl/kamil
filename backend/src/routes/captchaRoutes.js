const express = require('express');
const router = express.Router();
const { generateCaptcha, verifyCaptcha } = require('../services/captchaService');
const { asyncHandler } = require('../middleware/errorHandler');

router.get('/generate', asyncHandler(async (req, res) => {
  const captcha = generateCaptcha();
  
  res.json({
    success: true,
    data: {
      id: captcha.id,
      question: captcha.question
    }
  });
}));

router.post('/verify', asyncHandler(async (req, res) => {
  const { id, answer } = req.body;
  
  if (!id || !answer) {
    return res.status(400).json({
      success: false,
      message: 'Captcha ID and answer are required'
    });
  }
  
  const result = verifyCaptcha(id, answer);
  
  res.json({
    success: result.valid,
    message: result.valid ? 'Captcha verified' : result.error
  });
}));

module.exports = router;
