const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJsonAtomic } = require("../src/helpers/json-file.helper");

const DIR = path.join(__dirname, "..", "tmp", "test-json");

function fresh() {
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(DIR, { recursive: true });
}

test("readJson returns fallback for missing, empty and invalid files", () => {
  fresh();
  assert.deepEqual(readJson(path.join(DIR, "missing.json"), []), []);
  fs.writeFileSync(path.join(DIR, "empty.json"), "");
  assert.deepEqual(readJson(path.join(DIR, "empty.json"), { a: 1 }), { a: 1 });
  fs.writeFileSync(path.join(DIR, "bad.json"), "{");
  assert.deepEqual(readJson(path.join(DIR, "bad.json"), []), []);
  fs.rmSync(DIR, { recursive: true, force: true });
});

test("readJson returns fallback when the parsed type differs", () => {
  fresh();
  const file = path.join(DIR, "x.json");
  fs.writeFileSync(file, "null");
  assert.deepEqual(readJson(file, []), []);
  fs.writeFileSync(file, "{}");
  assert.deepEqual(readJson(file, []), []);
  fs.writeFileSync(file, "[1]");
  assert.deepEqual(readJson(file, []), [1]);
  fs.rmSync(DIR, { recursive: true, force: true });
});

test("writeJsonAtomic creates the folder, round trips and leaves no temp file", () => {
  fresh();
  const dir = path.join(DIR, "sub");
  const file = path.join(dir, "data.json");
  writeJsonAtomic(file, { a: [1, 2] });
  assert.deepEqual(readJson(file, {}), { a: [1, 2] });
  assert.deepEqual(
    fs.readdirSync(dir).filter((name) => name.includes(".tmp-")),
    [],
  );
  fs.rmSync(DIR, { recursive: true, force: true });
});
