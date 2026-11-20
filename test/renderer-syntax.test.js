const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

// The renderer scripts are not required by any unit test, so a syntax error would only show in the app.
const dir = path.join(__dirname, "..", "src", "renderer");

for (const file of fs.readdirSync(dir).filter((name) => name.endsWith(".js"))) {
  test(`renderer/${file} parses`, () => {
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--check", path.join(dir, file)], { stdio: "pipe" }));
  });
}
