const isAuth = require('./auth');

module.exports = (req, res, next) => {
  if (!req.get('Authorization')) {
    next();
    return;
  }

  isAuth(req, res, next);
};
