const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const {
  ENV_MARKER,
  FALLBACK_PATH,
  LOGIN_ENV_TIMEOUT_MS,
  createLoginEnvReader,
  loginEnvCommand,
  parseLoginEnv,
} = require("../src/helpers/shell-env.helper");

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

const baseEnv = {
  SHELL: "/bin/zsh",
  PATH: "/usr/bin",
  SSH_AUTH_SOCK: "/launchd/sock",
  ELECTRON_RUN_AS_NODE: "1",
  A: "app",
};

function fakeExec(results) {
  const calls = [];
  const exec = (command, args, options, callback) => {
    calls.push(options);
    const next = results.shift();
    callback(next.error ?? null, next.stdout ?? "");
  };
  return { exec, calls };
}

test("login env is merged over the app env, launchd vars stay, helper keys go", async () => {
  const stdout = ENV_MARKER + JSON.stringify({ PATH: "/opt/homebrew/bin:/usr/bin", A: "login", B: "b", DYJ_NODE: "n" });
  const { exec, calls } = fakeExec([{ stdout }]);
  const env = await createLoginEnvReader({ exec, baseEnv })();
  assert.deepEqual(env, {
    SHELL: "/bin/zsh",
    PATH: "/opt/homebrew/bin:/usr/bin",
    SSH_AUTH_SOCK: "/launchd/sock",
    A: "login",
    B: "b",
  });
  assert.equal(calls[0].timeout, LOGIN_ENV_TIMEOUT_MS);
  assert.equal(LOGIN_ENV_TIMEOUT_MS, 10000);
});

test("the login env promise is cached and shared", async () => {
  const stdout = ENV_MARKER + JSON.stringify({ PATH: "/x" });
  const { exec, calls } = fakeExec([{ stdout }]);
  const read = createLoginEnvReader({ exec, baseEnv });
  const [a, b] = await Promise.all([read(), read()]);
  assert.equal(a, b);
  assert.equal(await read(), a);
  assert.equal(calls.length, 1);
});

test("the fallback is not cached, the next call retries", async () => {
  const stdout = ENV_MARKER + JSON.stringify({ PATH: "/x" });
  const { exec, calls } = fakeExec([{ error: new Error("timeout") }, { stdout }]);
  const read = createLoginEnvReader({ exec, baseEnv });
  const first = await read();
  assert.deepEqual(first, { SHELL: "/bin/zsh", PATH: FALLBACK_PATH, SSH_AUTH_SOCK: "/launchd/sock", A: "app" });
  assert.equal((await read()).PATH, "/x");
  assert.equal(calls.length, 2);
});

test("real login shell run yields a PATH", { skip: !process.env.SHELL }, () => {
  const c = loginEnvCommand(process.env.SHELL, process.execPath);
  const stdout = execFileSync(c.command, c.args, { env: c.env, timeout: 10000, encoding: "utf8" });
  const env = parseLoginEnv(stdout);
  assert.ok(env);
  assert.ok(env.PATH.includes("/usr/bin"));
});
