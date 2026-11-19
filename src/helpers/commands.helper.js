const crypto = require("node:crypto");
const path = require("node:path");

const RUNTIMES = [
  { id: "bash", label: "bash" },
  { id: "zsh", label: "zsh" },
  { id: "sh", label: "sh" },
  { id: "fish", label: "fish" },
  { id: "applescript", label: "AppleScript" },
  { id: "jxa", label: "JavaScript for Automation" },
  { id: "python3", label: "python3" },
  { id: "node", label: "node" },
  { id: "custom", label: "Custom interpreter" },
];

const SUDO_HINT = "sudo needs a terminal. Turn on Run as administrator and drop sudo.";

function normalizeCommand(input) {
  const source = input || {};
  return {
    id: typeof source.id === "string" && source.id ? source.id : crypto.randomUUID(),
    name: String(source.name ?? "").trim(),
    runtime: typeof source.runtime === "string" && source.runtime ? source.runtime : "bash",
    interpreter: String(source.interpreter ?? "").trim(),
    script: String(source.script ?? ""),
    runAsAdmin: source.runAsAdmin === true,
  };
}

function validateCommand(cmd) {
  const errors = [];
  if (!cmd.name || !cmd.name.trim()) errors.push("Name is required");
  if (!RUNTIMES.some((r) => r.id === cmd.runtime)) errors.push("Unknown runtime");
  if (cmd.runtime === "custom" && !path.isAbsolute(cmd.interpreter || "")) {
    errors.push("Interpreter must be an absolute path");
  }
  if (!cmd.script || !cmd.script.trim()) errors.push("Script is required");
  return errors;
}

const SUDO_PATTERN = /(^|[\s;&|(])sudo(\s|$)/m;

function needsSudoHint(script, runAsAdmin) {
  return !runAsAdmin && SUDO_PATTERN.test(script);
}

module.exports = { RUNTIMES, SUDO_HINT, SUDO_PATTERN, normalizeCommand, validateCommand, needsSudoHint };
