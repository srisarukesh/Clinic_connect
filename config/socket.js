// Feature 14: Real-time notifications
// Simple singleton so any route file can grab the same io instance
// without passing it through every function call.

let io = null;

function init(server) {
  const { Server } = require('socket.io');
  io = new Server(server, {
    cors: { origin: '*' },
  });

  io.on('connection', (socket) => {
    // Each logged-in browser tab joins a private room named after its user id,
    // so we can push a notification to exactly that user (and no one else).
    socket.on('register', (userId) => {
      if (userId) socket.join(`user-${userId}`);
    });
  });

  return io;
}

function getIO() {
  return io;
}

// Push a notification to one specific user (if they're currently online)
function notifyUser(userId, payload) {
  if (io) io.to(`user-${userId}`).emit('notification', payload);
}

module.exports = { init, getIO, notifyUser };
