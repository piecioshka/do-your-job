const posix = require("node:path").posix;

/** Root-owned per-run directories live here; `/private/var/tmp` is sticky, so nobody else can remove them. */
const ADMIN_BASE_DIR = "/private/var/tmp";
const DIR_EXISTS_EXIT = 90;
const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function shellQuote(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

function appleScriptString(s) {
  return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function adminRunDir(runId, baseDir = ADMIN_BASE_DIR) {
  if (!RUN_ID.test(runId)) throw new TypeError(`Invalid run id: ${runId}`);
  return posix.join(baseDir, `do-your-job-${runId}`);
}

/**
 * The shell command root runs. Root creates `dir` itself (and fails if anything already sits at that path),
 * decodes the script into it, runs it in its own process group and hands the dir over to `uid` at the end.
 * Nothing root reads or writes exists before root creates it.
 */
function adminWrapper({ dir, scriptFile, script, command, args, path, uid }) {
  if (!Number.isInteger(uid) || uid < 0) throw new TypeError(`Invalid uid: ${uid}`);
  const d = shellQuote(dir);
  const file = (name) => shellQuote(posix.join(dir, name));
  const quotedScript = shellQuote(scriptFile);
  const encoded = shellQuote(Buffer.from(String(script), "utf8").toString("base64"));
  const refuse = shellQuote(`Do Your Job: ${dir} already exists, refusing to run`);
  // Only the job sees the user's PATH; every tool of the wrapper itself is called by absolute path.
  const job = ["/usr/bin/env", `PATH=${path}`, command, ...args].map(shellQuote).join(" ");
  return [
    "umask 077",
    `/bin/mkdir -m 755 ${d} || { echo ${refuse} >&2; exit ${DIR_EXISTS_EXIT}; }`,
    `printf %s ${encoded} | /usr/bin/base64 -D > ${quotedScript} || exit 91`,
    `/bin/chmod 700 ${quotedScript}`,
    `set -m; ${job} > ${file("out")} 2> ${file("err")} < /dev/null & echo $! > ${file("pid")}`,
    `/bin/chmod 644 ${file("pid")}`,
    "wait $!",
    `echo $? > ${file("code")}`,
    `/usr/sbin/chown -R ${uid} ${d}`,
  ].join("; ");
}

/** Kills the given process groups as root; anything that is not an integer above 1 is dropped (`-1` would mean every process). */
function adminKill(pids) {
  const groups = pids.filter((pid) => Number.isInteger(pid) && pid > 1).map((pid) => `-${pid}`);
  if (groups.length === 0) return "true";
  const list = groups.join(" ");
  return `kill -TERM -- ${list} 2>/dev/null; /bin/sleep 3; kill -KILL -- ${list} 2>/dev/null; true`;
}

/** `{ admin: false }` drops the privilege request (tests only). */
function osascriptArgs(shellCommand, { admin = true } = {}) {
  const suffix = admin ? " with administrator privileges" : "";
  return ["-e", "do shell script " + appleScriptString(shellCommand) + suffix];
}

function isAdminCancel(code, stderr) {
  return code !== 0 && stderr.includes("(-128)");
}

module.exports = {
  ADMIN_BASE_DIR,
  shellQuote,
  appleScriptString,
  adminRunDir,
  adminWrapper,
  adminKill,
  osascriptArgs,
  isAdminCancel,
};
