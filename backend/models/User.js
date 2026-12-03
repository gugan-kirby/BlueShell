const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name:         { type: String, required: true, trim: true },
    email:        { type: String, required: true, unique: true, lowercase: true, trim: true },
    password:     { type: String, required: true, minlength: 6 },
    phone:        { type: String, default: "" },
    address:      {
      street:  { type: String, default: "" },
      city:    { type: String, default: "" },
      state:   { type: String, default: "" },
      pincode: { type: String, default: "" },
    },
    role:         { type: String, enum: ["user", "admin"], default: "user" },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true, optimisticConcurrency: true }
);

/* ── Never serialize credentials or internal counters ── */
userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.tokenVersion;
    delete ret.__v;
    return ret;
  },
});

/* ── Passwords change only via save() ── */
/* Hashing and the tokenVersion bump live in pre-save. Update queries that touch
   password, and whole-document replaces, are rejected. Best-effort guard: never
   write passwords except via save(). */
const mentionsPassword = ([key, value]) =>
  key === "password" ||
  (key.startsWith("$") && value && typeof value === "object" &&
    ("password" in value || (key === "$rename" && Object.values(value).includes("password"))));

userSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function () {
  if (this.getOptions().upsert) throw new Error("Upserts are not allowed on User");
  const update = this.getUpdate() || {};
  if (Array.isArray(update)) throw new Error("Pipeline updates are not allowed on User");
  if (Object.entries(update).some(mentionsPassword)) throw new Error("Use save() to change passwords");
});

userSchema.pre(["replaceOne", "findOneAndReplace"], function () {
  throw new Error("Replacing User documents is not allowed; use save()");
});

userSchema.pre("insertMany", function () {
  throw new Error("insertMany is not allowed on User; use create()");
});

/* Passwords are ALWAYS hashed — never stored in plain text */
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  /* Invalidate every token issued before this password change */
  if (!this.isNew) this.tokenVersion += 1;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.toSafeJSON = function () {
  return {
    _id:     this._id,
    name:    this.name,
    email:   this.email,
    phone:   this.phone,
    address: this.address,
    role:    this.role,
  };
};

module.exports = mongoose.model("User", userSchema);
