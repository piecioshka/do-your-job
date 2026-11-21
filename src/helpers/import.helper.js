const path = require("node:path");
const { normalizeCommand, validateCommand } = require("./commands.helper");
const { exportEntries } = require("./export.helper");

/** Runtime of a loose script file; JXA and node share `.js`, so `.js` files become node. */
const RUNTIME_BY_EXTENSION = {
  ".sh": "bash",
  ".bash": "bash",
  ".zsh": "zsh",
  ".fish": "fish",
  ".applescript": "applescript",
  ".py": "python3",
  ".js": "node",
};

const MANIFEST = "commands.json";

/** Files of the archive without macOS metadata (`__MACOSX/`) and hidden files. */
function visibleFiles(files) {
  return files.filter((file) => !file.name.startsWith("__MACOSX/") && !path.posix.basename(file.name).startsWith("."));
}

function parseManifest(file) {
  try {
    const list = JSON.parse(file.data.toString("utf8"));
    return Array.isArray(list) ? list.map(normalizeCommand) : null;
  } catch {
    return null;
  }
}

/**
 * Commands from an archive made by Export: `commands.json` gives runtimes and settings, and a script file
 * next to it, named the way Export names it, wins over the script in the JSON (so edited files count).
 */
function commandsFromManifest(manifest, list, files) {
  const dir = path.posix.dirname(manifest.name);
  const scripts = new Map(
    files.filter((file) => path.posix.dirname(file.name) === dir).map((file) => [path.posix.basename(file.name), file]),
  );
  const names = exportEntries(list).map((entry) => entry.name);
  return list.map((command, index) => {
    const file = scripts.get(names[index]);
    return file ? { ...command, script: file.data.toString("utf8") } : command;
  });
}

/** Commands from loose script files: the name without the extension, the runtime from the extension. */
function commandsFromScripts(files) {
  return files.flatMap((file) => {
    const base = path.posix.basename(file.name);
    const extension = path.posix.extname(base).toLowerCase();
    const runtime = RUNTIME_BY_EXTENSION[extension];
    if (!runtime) return [];
    return [{ name: base.slice(0, -extension.length), runtime, script: file.data.toString("utf8") }];
  });
}

function commandsFromArchive(files) {
  const visible = visibleFiles(files);
  const manifest = visible.find((file) => path.posix.basename(file.name) === MANIFEST);
  const list = manifest ? parseManifest(manifest) : null;
  return list ? commandsFromManifest(manifest, list, visible) : commandsFromScripts(visible);
}

const sameCommand = (command) =>
  JSON.stringify([command.name, command.runtime, command.interpreter, command.script, command.runAsAdmin]);

/**
 * What importing `files` (from `readZip`) adds to `existing`: new commands with fresh ids, leaving out
 * incomplete ones (`invalid`) and exact copies of commands already in the list (`duplicates`).
 */
function planImport(files, existing) {
  const seen = new Set(existing.map(sameCommand));
  const added = [];
  let invalid = 0;
  let duplicates = 0;
  for (const candidate of commandsFromArchive(files)) {
    const command = normalizeCommand({ ...candidate, id: undefined });
    const key = sameCommand(command);
    if (validateCommand(command).length > 0) invalid += 1;
    else if (seen.has(key)) duplicates += 1;
    else {
      seen.add(key);
      added.push(command);
    }
  }
  return { added, invalid, duplicates };
}

const commands = (count) => `${count} ${count === 1 ? "command" : "commands"}`;

/** Text of the dialog shown after an import. */
function importSummary({ added, invalid, duplicates }) {
  const details = [];
  if (duplicates > 0) details.push(`${commands(duplicates)} already in the list.`);
  if (invalid > 0) details.push(`${commands(invalid)} skipped: missing name, script or interpreter.`);
  const admin = added.filter((command) => command.runAsAdmin).length;
  if (admin > 0) details.push(`${commands(admin)} run as administrator. Check the scripts before running them.`);
  if (added.length === 0 && details.length === 0)
    details.push("The zip has no scripts (.sh, .zsh, .fish, .applescript, .py, .js).");
  return {
    message: added.length > 0 ? `Imported ${commands(added.length)}` : "Nothing to import",
    detail: details.join("\n"),
  };
}

module.exports = { planImport, importSummary };
