const os = require("node:os");
const { execFile } = require("node:child_process");

const FALLBACK_PATH = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
const ENV_MARKER = "__DO_YOUR_JOB_ENV__";
const LOGIN_ENV_TIMEOUT_MS = 10000;
const MINIMAL_KEYS = ["HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG"];
const HELPER_KEYS = ["DYJ_NODE", "DYJ_MARKER", "ELECTRON_RUN_AS_NODE"];
const PRINT_ENV = "\"$DYJ_NODE\" -e 'process.stdout.write(process.env.DYJ_MARKER + JSON.stringify(process.env))'";

function loginEnvCommand(shell, nodePath) {
  const minimal = {};
  for (const key of MINIMAL_KEYS) {
    if (process.env[key] !== undefined) minimal[key] = process.env[key];
  }
  return {
    command: shell,
    args: ["-l", "-c", PRINT_ENV],
    env: {
      ...minimal,
      PATH: FALLBACK_PATH,
      DYJ_NODE: nodePath,
      DYJ_MARKER: ENV_MARKER,
      ELECTRON_RUN_AS_NODE: "1",
    },
  };
}

function parseAfter(stdout, index) {
  try {
    return JSON.parse(stdout.slice(index + ENV_MARKER.length));
  } catch {
    return null;
  }
}

/** The only place that drops the helper keys; returns a copy. */
function withoutHelperKeys(env) {
  const result = { ...env };
  for (const key of HELPER_KEYS) delete result[key];
  return result;
}

function cleanEnv(parsed) {
  if (typeof parsed !== "object" || typeof parsed.PATH !== "string") return null;
  return withoutHelperKeys(parsed);
}

// The dumped env contains DYJ_MARKER itself, so the last marker may sit inside the JSON:
// walk the markers from the end until one yields valid JSON.
function parseLoginEnv(stdout) {
  let index = stdout.lastIndexOf(ENV_MARKER);
  while (index !== -1) {
    const parsed = parseAfter(stdout, index);
    if (parsed) return cleanEnv(parsed);
    index = index === 0 ? -1 : stdout.lastIndexOf(ENV_MARKER, index - 1);
  }
  return null;
}

/** The app env (keeps launchd vars such as SSH_AUTH_SOCK) with the login shell's env on top. */
function mergeEnv(baseEnv, loginEnv) {
  return withoutHelperKeys({ ...baseEnv, ...loginEnv });
}

function fallbackEnv(baseEnv) {
  return mergeEnv(baseEnv, { PATH: FALLBACK_PATH });
}

/**
 * Returns a reader of the login shell environment. A successful read is cached (as a Promise, so parallel
 * callers share one shell); a failed one yields the fallback and is not cached, so the next call retries.
 */
function createLoginEnvReader({ exec = execFile, baseEnv = process.env } = {}) {
  let pending = null;
  return function readLoginEnv() {
    if (pending) return pending;
    const shell = baseEnv.SHELL || os.userInfo().shell || "/bin/zsh";
    const { command, args, env } = loginEnvCommand(shell, process.execPath);
    let resolve;
    const attempt = new Promise((done) => (resolve = done));
    pending = attempt;
    exec(command, args, { env, timeout: LOGIN_ENV_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      const loginEnv = !error && parseLoginEnv(stdout);
      if (loginEnv) return resolve(mergeEnv(baseEnv, loginEnv));
      if (pending === attempt) pending = null;
      resolve(fallbackEnv(baseEnv));
    });
    return attempt;
  };
}

const readLoginEnv = createLoginEnvReader();

module.exports = {
  FALLBACK_PATH,
  ENV_MARKER,
  LOGIN_ENV_TIMEOUT_MS,
  loginEnvCommand,
  parseLoginEnv,
  createLoginEnvReader,
  readLoginEnv,
};
