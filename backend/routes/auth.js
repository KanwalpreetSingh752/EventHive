const express = require('express');
const { body } = require('express-validator');

const authController = require('../controllers/auth');

const router = express.Router();

router.post(
  '/signup',
  [
    body('name')
      .isString()
      .withMessage('Name must be a string')
      .bail()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Name must be at least 2 characters'),
    body('email')
      .isString()
      .withMessage('Email must be a string')
      .bail()
      .trim()
      .normalizeEmail()
      .isEmail()
      .withMessage('Email must be valid'),
    body('password')
      .isString()
      .withMessage('Password must be a string')
      .bail()
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters')
  ],
  authController.signup
);

router.post(
  '/login',
  [
    body('email')
      .isString()
      .withMessage('Email must be a string')
      .bail()
      .trim()
      .normalizeEmail()
      .isEmail()
      .withMessage('Email must be valid'),
    body('password')
      .isString()
      .withMessage('Password must be a string')
      .bail()
      .notEmpty()
      .withMessage('Password is required')
  ],
  authController.login
);

module.exports = router;
