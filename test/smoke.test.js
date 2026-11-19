const { test } = require("node:test");
const assert = require("node:assert/strict");

test("config has the app identity", () => {
  const pkg = require("../package.json");
  assert.equal(pkg.name, "do-your-job");
  assert.equal(pkg.version, "0.1.0");
});
