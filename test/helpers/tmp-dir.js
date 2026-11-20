const fs = require("node:fs");
const path = require("node:path");
const { afterEach, beforeEach } = require("node:test");

const TMP_ROOT = path.join(__dirname, "..", "..", "tmp");
let counter = 0;

const remove = (dir) => fs.rmSync(dir, { recursive: true, force: true });

/** A new empty dir under the repo's `tmp/`, unique for this process. */
function freshDir(name) {
  counter += 1;
  const dir = path.join(TMP_ROOT, `test-${name}-${process.pid}-${counter}`);
  remove(dir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** A fresh dir for one test, removed when the test ends, also when an assertion fails. */
function tmpDir(t, name) {
  const dir = freshDir(name);
  t.after(() => remove(dir));
  return dir;
}

/** A fresh dir for every test of the file (`beforeEach`/`afterEach`); call the returned getter inside a test. */
function tmpDirEach(name) {
  let dir = null;
  beforeEach(() => {
    dir = freshDir(name);
  });
  afterEach(() => {
    if (dir) remove(dir);
    dir = null;
  });
  return () => dir;
}

module.exports = { tmpDir, tmpDirEach };
