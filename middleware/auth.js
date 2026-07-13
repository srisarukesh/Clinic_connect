// Simple session-based auth guards for the EJS-rendered app

function isLoggedIn(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  req.flash('error', 'Please log in to continue');
  return res.redirect('/login');
}

function hasRole(...roles) {
  return (req, res, next) => {
    if (req.session && req.session.user && roles.includes(req.session.user.role)) {
      return next();
    }
    req.flash('error', 'You do not have permission to view that page');
    return res.redirect('/');
  };
}

// Makes the logged-in user (or null) available inside every EJS view as `currentUser`
function attachUserToLocals(req, res, next) {
  res.locals.currentUser = (req.session && req.session.user) || null;
  res.locals.messages = {
    success: req.flash('success'),
    error: req.flash('error'),
  };
  next();
}

module.exports = { isLoggedIn, hasRole, attachUserToLocals };
