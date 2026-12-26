function formatDbError(error) {
  if (!error) {
    return { status: 500, message: "Unknown database error" };
  }

  // Invalid MongoDB ObjectId format
  if (error.name === "CastError") {
    return {
      status: 400,
      message: `Invalid ${error.path}: ${error.value}`,
    };
  }

  // Mongoose schema validation error
  if (error.name === "ValidationError") {
    const messages = Object.values(error.errors).map((err) => err.message);
    return {
      status: 400,
      message: messages.join(", "),
    };
  }

  // Duplicate key error (e.g., unique email or duplicate snapshot version)
  if (error.code === 11000) {
    const field = Object.keys(error.keyValue || {})[0] || "field";
    return {
      status: 409,
      message: `Duplicate value for ${field}`,
    };
  }

  return {
    status: 500,
    message: error.message || "Database operation failed",
  };
}

module.exports = { formatDbError };