/* Escape user input before embedding it in a RegExp / $regex */
function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
}

module.exports = { escapeRegex };
