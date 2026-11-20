const crypto = require("node:crypto");
const path = require("node:path");

/** `highlight` is the Prism grammar the script editor colors the runtime's code with (null: plain text). */
const RUNTIMES = [
  { id: "bash", label: "bash", highlight: "bash" },
  { id: "zsh", label: "zsh", highlight: "bash" },
  { id: "sh", label: "sh", highlight: "bash" },
  { id: "fish", label: "fish", highlight: "bash" },
  { id: "applescript", label: "AppleScript", highlight: "applescript" },
  { id: "jxa", label: "JavaScript for Automation", highlight: "javascript" },
  { id: "python3", label: "python3", highlight: "python" },
  { id: "node", label: "node", highlight: "javascript" },
  { id: "custom", label: "Custom interpreter", highlight: null },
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

/** A script that calls `sudo`; the edit form shows `SUDO_HINT` for it unless Run as administrator is on. */
const SUDO_PATTERN = /(^|[\s;&|(])sudo(\s|$)/m;

/** A name for the copy that no command in `list` uses yet: "X (copy)", then "X (copy 2)", ... */
function copyName(name, list) {
  const taken = new Set(list.map((item) => item.name));
  let candidate = `${name} (copy)`;
  for (let n = 2; taken.has(candidate); n++) candidate = `${name} (copy ${n})`;
  return candidate;
}

/** Copies the command `id` with a new id, placed right after it; null when `id` is unknown. */
function duplicateCommand(list, id) {
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const copy = { ...list[index], id: crypto.randomUUID(), name: copyName(list[index].name, list) };
  return { list: [...list.slice(0, index + 1), copy, ...list.slice(index + 1)], copy };
}

/**
 * The list in the order of `ids`: duplicates and unknown ids are ignored, commands missing from `ids`
 * keep their old order at the end.
 */
function reorderCommands(list, ids) {
  const byId = new Map(list.map((item) => [item.id, item]));
  const wanted = [...new Set(Array.isArray(ids) ? ids : [])];
  const ordered = wanted.filter((id) => byId.has(id)).map((id) => byId.get(id));
  const rest = list.filter((item) => !wanted.includes(item.id));
  return [...ordered, ...rest];
}

module.exports = {
  RUNTIMES,
  SUDO_HINT,
  SUDO_PATTERN,
  normalizeCommand,
  validateCommand,
  duplicateCommand,
  reorderCommands,
};
