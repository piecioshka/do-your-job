const os = require("node:os");
const { execFile } = require("node:child_process");

const FALLBACK_PATH = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
const ENV_MARKER = "__DO_YOUR_JOB_ENV__";
const MINIMAL_KEYS = ["HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG"];
const HELPER_KEYS = ["DYJ_NODE", "DYJ_MARKER", "ELECTRON_RUN_AS_NODE"];
const PRINT_ENV = "\"$DYJ_NODE\" -e 'process.stdout.write(process.env.DYJ_MARKER + JSON.stringify(process.env))'";

let cached = null;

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

function cleanEnv(parsed) {
  if (typeof parsed !== "object" || typeof parsed.PATH !== "string") return null;
  for (const key of HELPER_KEYS) delete parsed[key];
  return parsed;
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

function fallbackEnv() {
  return { ...process.env, PATH: FALLBACK_PATH };
}

function readLoginEnv() {
  if (cached) return Promise.resolve(cached);
  const shell = process.env.SHELL || os.userInfo().shell || "/bin/zsh";
  const { command, args, env } = loginEnvCommand(shell, process.execPath);
  return new Promise((resolve) => {
    execFile(command, args, { env, timeout: 5000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      cached = (!error && parseLoginEnv(stdout)) || fallbackEnv();
      resolve(cached);
    });
  });
}

module.exports = { FALLBACK_PATH, ENV_MARKER, loginEnvCommand, parseLoginEnv, readLoginEnv };
