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

/* ── Passwords change only via save(): hashing + tokenVersion bump live in pre-save ──
   Rejects pipeline updates and any top-level / $set / $setOnInsert / $unset / $rename
   mention of password. Replace queries are covered too.
   best-effort guard; never write passwords except via save() */
userSchema.pre(
  ["findOneAndUpdate", "updateOne", "updateMany", "replaceOne", "findOneAndReplace"],
  function () {
    const update = this.getUpdate() || {};
    const touchesPassword =
      Array.isArray(update) ||
      "password" in update ||
      ["$set", "$setOnInsert", "$unset", "$rename"].some((op) => update[op] && "password" in update[op]);
    if (touchesPassword) throw new Error("Use save() to change passwords");
  }
);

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
