const User           = require("../models/User");
const { signToken }  = require("../utils/token");
const { createUser } = require("./helpers");

test("concurrent password changes cannot both succeed", async () => {
  const { user } = await createUser();
  const a = await User.findById(user._id);
  const b = await User.findById(user._id);
  a.password = "first-new-pass";
  b.password = "second-new-pass";
  await a.save();
  await expect(b.save()).rejects.toMatchObject({ name: "VersionError" });
  expect((await User.findById(user._id)).tokenVersion).toBe(1);
});

test("toJSON never exposes password, tokenVersion or __v", async () => {
  const { user } = await createUser();
  const json = (await User.findById(user._id)).toJSON();
  expect(json.password).toBeUndefined();
  expect(json.tokenVersion).toBeUndefined();
  expect(json.__v).toBeUndefined();
  expect(json.email).toBe(user.email);
});

test("password cannot be changed through update queries", async () => {
  const { user } = await createUser();
  await expect(User.findByIdAndUpdate(user._id, { password: "plain" })).rejects.toThrow(/save\(\)/);
  await expect(User.updateOne({ _id: user._id }, { $set: { password: "plain" } })).rejects.toThrow(/save\(\)/);
});

test("signToken refuses a user document without a numeric tokenVersion", () => {
  expect(() => signToken({ _id: "abc" })).toThrow(/tokenVersion/);
});
