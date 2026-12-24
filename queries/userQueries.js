const User = require("../models/User");

async function createUser({ name, email, passwordHash, role = "editor" }) {
  return User.create({
    name,
    email,
    passwordHash,
    role,
  });
}

async function getUserById(userId) {
  return User.findById(userId).select("-passwordHash").lean();
}

async function getUserByEmail(email) {
  return User.findOne({ email: email.toLowerCase().trim() }).lean();
}

async function updateUserRole(userId, role) {
  return User.findByIdAndUpdate(
    userId,
    { $set: { role } },
    { new: true, runValidators: true }
  )
    .select("-passwordHash")
    .lean();
}

async function listUsersByRole(role) {
  return User.find({ role }).select("-passwordHash").sort({ name: 1 }).lean();
}

module.exports = {
  createUser,
  getUserById,
  getUserByEmail,
  updateUserRole,
  listUsersByRole,
};