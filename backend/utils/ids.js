/* A 24-hex Mongo ObjectId string — the only id shape we accept from clients */
const OBJECT_ID = /^[0-9a-f]{24}$/i;

const isObjectId = (value) => typeof value === "string" && OBJECT_ID.test(value);

module.exports = { OBJECT_ID, isObjectId };
