const { scriptExtension } = require("./runtimes.helper");

const SHELL_RUNTIMES = new Set(["bash", "zsh", "sh", "fish", "custom"]);

/** A file name from a command name: no path separators, colons or control characters, never empty. */
function safeFileName(name) {
  const cleaned = String(name)
    .replace(/[\u0000-\u001f\u007f/\\:]/g, "-")
    .replace(/^[.\s]+|\s+$/g, "")
    .slice(0, 120);
  return cleaned || "command";
}

/**
 * Zip entries for `commands`: one script file per command (shell scripts executable), named after the
 * command, with " (2)", " (3)", ... for repeated names, plus `commands.json` with the full list.
 */
function exportEntries(commands) {
  const taken = new Set();
  const entries = commands.map((command) => {
    const base = safeFileName(command.name);
    const extension = scriptExtension(command.runtime);
    let name = base + extension;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} (${n})${extension}`;
    taken.add(name.toLowerCase());
    return { name, data: command.script, mode: SHELL_RUNTIMES.has(command.runtime) ? 0o755 : 0o644 };
  });
  entries.push({ name: "commands.json", data: JSON.stringify(commands, null, 2) + "\n" });
  return entries;
}

/** `do-your-job-scripts-YYYY-MM-DD.zip`, local date. */
function exportFileName(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `do-your-job-scripts-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`;
}

module.exports = { safeFileName, exportEntries, exportFileName };
