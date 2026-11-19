function shellQuote(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

function appleScriptString(s) {
  return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function adminWrapper({ command, args, path, stdoutFile, stderrFile, pidFile, codeFile }) {
  const run = [command, ...args].map(shellQuote).join(" ");
  return [
    `set -m; PATH=${shellQuote(path)}; export PATH; ${run} > ${shellQuote(stdoutFile)} 2> ${shellQuote(stderrFile)} < /dev/null & echo $! > ${shellQuote(pidFile)}`,
    "wait $!",
    `echo $? > ${shellQuote(codeFile)}`,
  ].join("; ");
}

function adminKill(pids) {
  const valid = pids.map(Number).filter(Number.isInteger);
  if (valid.length === 0) return "true";
  const groups = valid.map((pid) => `-${pid}`).join(" ");
  return `kill -TERM -- ${groups} 2>/dev/null; sleep 3; kill -KILL -- ${groups} 2>/dev/null; true`;
}

function osascriptArgs(shellCommand) {
  return ["-e", "do shell script " + appleScriptString(shellCommand) + " with administrator privileges"];
}

function isAdminCancel(code, stderr) {
  return code !== 0 && stderr.includes("(-128)");
}

module.exports = { shellQuote, appleScriptString, adminWrapper, adminKill, osascriptArgs, isAdminCancel };
