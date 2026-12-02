const User          = require("../models/User");
const { signToken } = require("../utils/token");

const TEST_PASSWORD = "secret123";
let seq = 0;

/* ── Fixtures ── */

async function createUser(overrides = {}) {
  seq += 1;
  const user = await User.create({
    name: `User ${seq}`,
    email: `user${seq}@test.com`,
    password: TEST_PASSWORD,
    role: "user",
    ...overrides,
  });
  return { user, token: signToken(user) };
}

const createAdmin = (overrides = {}) => createUser({ role: "admin", ...overrides });

/* ── Request helpers ── */
const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, createAdmin, auth, TEST_PASSWORD };
