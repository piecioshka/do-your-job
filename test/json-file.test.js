const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readJson, readTextOr, writeJsonAtomic } = require("../src/helpers/json-file.helper");
const { tmpDir } = require("./helpers/tmp-dir");

test("readJson returns fallback for missing, empty and invalid files", (t) => {
  const dir = tmpDir(t, "json");
  assert.deepEqual(readJson(path.join(dir, "missing.json"), []), []);
  fs.writeFileSync(path.join(dir, "empty.json"), "");
  assert.deepEqual(readJson(path.join(dir, "empty.json"), { a: 1 }), { a: 1 });
  fs.writeFileSync(path.join(dir, "bad.json"), "{");
  assert.deepEqual(readJson(path.join(dir, "bad.json"), []), []);
});

test("readJson returns fallback when the parsed type differs", (t) => {
  const file = path.join(tmpDir(t, "json"), "x.json");
  fs.writeFileSync(file, "null");
  assert.deepEqual(readJson(file, []), []);
  fs.writeFileSync(file, "{}");
  assert.deepEqual(readJson(file, []), []);
  fs.writeFileSync(file, "[1]");
  assert.deepEqual(readJson(file, []), [1]);
});

test("writeJsonAtomic creates the folder, round trips and leaves no temp file", (t) => {
  const dir = path.join(tmpDir(t, "json"), "sub");
  const file = path.join(dir, "data.json");
  writeJsonAtomic(file, { a: [1, 2] });
  assert.deepEqual(readJson(file, {}), { a: [1, 2] });
  assert.deepEqual(
    fs.readdirSync(dir).filter((name) => name.includes(".tmp-")),
    [],
  );
});

test("readTextOr returns the text, or the fallback when the file cannot be read", (t) => {
  const dir = tmpDir(t, "json");
  const file = path.join(dir, "a.txt");
  fs.writeFileSync(file, "zażółć\n");
  assert.equal(readTextOr(file), "zażółć\n");
  assert.equal(readTextOr(path.join(dir, "missing.txt")), "");
  assert.equal(readTextOr(path.join(dir, "missing.txt"), "none"), "none");
  assert.equal(readTextOr(dir, "dir"), "dir");
});
