const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { ENV_MARKER, FALLBACK_PATH, loginEnvCommand, parseLoginEnv } = require("../src/helpers/shell-env.helper");

test("FALLBACK_PATH value", () => {
  assert.equal(FALLBACK_PATH, "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin");
});

test("parseLoginEnv takes JSON after the last marker and drops helper keys", () => {
  const out = "Welcome to fish\n" + ENV_MARKER + JSON.stringify({ PATH: "/a:/b", DYJ_NODE: "x", HOME: "/h" });
  assert.deepEqual(parseLoginEnv(out), { PATH: "/a:/b", HOME: "/h" });
});

test("parseLoginEnv drops DYJ_MARKER and ELECTRON_RUN_AS_NODE", () => {
  const env = { PATH: "/a", DYJ_MARKER: "m", ELECTRON_RUN_AS_NODE: "1" };
  assert.deepEqual(parseLoginEnv(ENV_MARKER + JSON.stringify(env)), { PATH: "/a" });
});

test("parseLoginEnv returns null on bad input", () => {
  assert.equal(parseLoginEnv("nothing here"), null);
  assert.equal(parseLoginEnv(ENV_MARKER + "{"), null);
  assert.equal(parseLoginEnv(ENV_MARKER + JSON.stringify({ HOME: "/h" })), null);
});

test("loginEnvCommand shape", () => {
  const c = loginEnvCommand("/bin/zsh", "/n/node");
  assert.equal(c.command, "/bin/zsh");
  assert.deepEqual(c.args.slice(0, 2), ["-l", "-c"]);
  assert.equal(c.env.DYJ_NODE, "/n/node");
  assert.equal(c.env.DYJ_MARKER, ENV_MARKER);
  assert.equal(c.env.ELECTRON_RUN_AS_NODE, "1");
  assert.equal(c.env.PATH, FALLBACK_PATH);
});

test("real login shell run yields a PATH", { skip: !process.env.SHELL }, () => {
  const c = loginEnvCommand(process.env.SHELL, process.execPath);
  const stdout = execFileSync(c.command, c.args, { env: c.env, timeout: 5000, encoding: "utf8" });
  const env = parseLoginEnv(stdout);
  assert.ok(env);
  assert.ok(env.PATH.includes("/usr/bin"));
});
