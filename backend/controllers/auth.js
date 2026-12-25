const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');

const prisma = require('../util/prisma');

exports.signup = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const error = new Error('Validation failed, entered data is incorrect');
    error.statusCode = 422;
    error.data = errors.array();
    throw error;
  }

  const email = req.body.email;

  prisma.user
    .findUnique({ where: { email: email } })
    .then((existingUser) => {
      if (existingUser) {
        const error = new Error('A user with this email already exists');
        error.statusCode = 409;
        throw error;
      }

      return bcrypt.hash(req.body.password, 12);
    })
    .then((passwordHash) => {
      return prisma.user.create({
        data: {
          name: req.body.name,
          email: email,
          passwordHash: passwordHash
        }
      });
    })
    .then((user) => {
      res.status(201).json({
        message: 'User created successfully',
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        }
      });
    })
    .catch((err) => {
      if (err.code === 'P2002') {
        err.statusCode = 409;
        err.message = 'A user with this email already exists';
      }

      if (!err.statusCode) {
        err.statusCode = 500;
      }
      next(err);
    });
};

exports.login = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const error = new Error('Validation failed, entered data is incorrect');
    error.statusCode = 422;
    error.data = errors.array();
    throw error;
  }

  const email = req.body.email;

  prisma.user
    .findUnique({ where: { email: email } })
    .then((user) => {
      if (!user) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        throw error;
      }

      return bcrypt.compare(req.body.password, user.passwordHash).then((isValid) => {
        return { user: user, isValid: isValid };
      });
    })
    .then(({ user, isValid }) => {
      if (!isValid) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        throw error;
      }

      if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET must be configured before starting the API');
      }

      const token = jwt.sign(
        { userId: user.id },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN ?? '1h' }
      );

      res.status(200).json({
        message: 'Login successful',
        token: token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        }
      });
    })
    .catch((err) => {
      if (!err.statusCode) {
        err.statusCode = 500;
      }
      next(err);
    });
};
