const fs = require("node:fs");
const path = require("node:path");

function kindOf(value) {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : typeof value;
}

/** The file's text, or `fallback` when it cannot be read. */
function readTextOr(file, fallback = "") {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return fallback;
  }
}

function readJson(file, fallback) {
  try {
    const parsed = JSON.parse(readTextOr(file));
    return kindOf(parsed) === kindOf(fallback) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

module.exports = { readJson, readTextOr, writeJsonAtomic };
