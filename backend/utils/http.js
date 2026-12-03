/* Map Mongoose input errors to 4xx; everything else is a generic 500 (details go to the log) */
function sendError(res, err) {
  if (err?.name === "CastError") {
    if (err.path === "_id") return res.status(404).json({ success: false, message: "Not found" });
    return res.status(400).json({ success: false, message: "Invalid data", errors: [`Invalid value for ${err.path}`] });
  }
  if (err?.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Invalid data",
      errors:  Object.values(err.errors || {}).map((e) => e.message),
    });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: "Internal server error" });
}

module.exports = { sendError };
