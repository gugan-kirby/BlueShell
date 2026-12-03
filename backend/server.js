const config    = require("./config/env");
const connectDB = require("./config/db");
const app       = require("./app");

/* Fail fast on missing configuration before accepting traffic */
config.validate();

connectDB();
app.listen(config.port, () => console.log(`🚀 Server running on http://localhost:${config.port}`));
