const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createZip, readZip } = require("../src/helpers/zip.helper");
const { exportEntries } = require("../src/helpers/export.helper");
const { importSummary, planImport } = require("../src/helpers/import.helper");
const { tmpDir } = require("./helpers/tmp-dir");

const command = (id, name, runtime, script, extra = {}) => ({
  id,
  name,
  runtime,
  interpreter: "",
  script,
  runAsAdmin: false,
  ...extra,
});
const file = (name, text) => ({ name, data: Buffer.from(text, "utf8") });

test("readZip reads back what createZip wrote", () => {
  const files = readZip(
    createZip([
      { name: "Wyłącz 💼.sh", data: "echo ą\n" },
      { name: "empty.py", data: "" },
    ]),
  );
  assert.deepEqual(
    files.map((entry) => [entry.name, entry.data.toString("utf8")]),
    [
      ["Wyłącz 💼.sh", "echo ą\n"],
      ["empty.py", ""],
    ],
  );
});

test("readZip reads an archive made by the system zip, folders included", (t) => {
  const dir = tmpDir(t, "import");
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.writeFileSync(path.join(dir, "scripts", "a.sh"), "echo a\n".repeat(200));
  execFileSync("/usr/bin/zip", ["-qr", "out.zip", "scripts"], { cwd: dir });
  const files = readZip(fs.readFileSync(path.join(dir, "out.zip")));
  assert.deepEqual(
    files.map((entry) => [entry.name, entry.data.length]),
    [["scripts/a.sh", 1400]],
  );
});

test("readZip rejects files that are not zips, damaged or too large", () => {
  assert.throws(() => readZip(Buffer.from("hello world, not a zip at all")), /Not a zip file/);
  const zip = createZip([{ name: "a.sh", data: "echo a\n" }]);
  const damaged = Buffer.from(zip);
  damaged[40] ^= 0xff;
  assert.throws(() => readZip(damaged), /Damaged/);
  assert.throws(() => readZip(createZip([{ name: "a.sh", data: "x".repeat(100) }]), { maxBytes: 10 }), /too large/);
});

test("planImport restores an export with new ids, settings and edited script files", () => {
  const list = [
    command("1", "Sleep off", "bash", "pmset", { runAsAdmin: true }),
    command("2", "Hi", "applescript", 'say "hi"'),
    command("3", "Run", "custom", "x", { interpreter: "/usr/local/bin/ruby" }),
  ];
  const files = exportEntries(list).map((entry) => ({ name: entry.name, data: Buffer.from(entry.data) }));
  files[1] = file("Hi.applescript", 'say "edited"');
  const { added, invalid, duplicates } = planImport(files, []);
  assert.equal(invalid, 0);
  assert.equal(duplicates, 0);
  assert.deepEqual(
    added.map(({ id, ...rest }) => rest),
    [
      { name: "Sleep off", runtime: "bash", interpreter: "", script: "pmset", runAsAdmin: true },
      { name: "Hi", runtime: "applescript", interpreter: "", script: 'say "edited"', runAsAdmin: false },
      { name: "Run", runtime: "custom", interpreter: "/usr/local/bin/ruby", script: "x", runAsAdmin: false },
    ],
  );
  assert.ok(added.every((item) => !["1", "2", "3"].includes(item.id)));
});

test("planImport turns loose scripts into commands by extension and skips the rest", () => {
  const files = [
    file("folder/Backup.sh", "rsync"),
    file("Calc.py", "print(1)"),
    file("Tool.JS", "console.log(1)"),
    file("notes.txt", "x"),
    file(".hidden.sh", "x"),
    file("__MACOSX/._Backup.sh", "x"),
    file("Empty.zsh", "  \n"),
  ];
  const { added, invalid } = planImport(files, []);
  assert.deepEqual(
    added.map((item) => [item.name, item.runtime, item.script]),
    [
      ["Backup", "bash", "rsync"],
      ["Calc", "python3", "print(1)"],
      ["Tool", "node", "console.log(1)"],
    ],
  );
  assert.equal(invalid, 1);
});

test("planImport skips commands that are already in the list, also within the zip", () => {
  const existing = [command("1", "Backup", "bash", "rsync")];
  const files = [file("Backup.sh", "rsync"), file("New.sh", "ls"), file("x/New.sh", "ls")];
  const { added, duplicates } = planImport(files, existing);
  assert.deepEqual(
    added.map((item) => item.name),
    ["New"],
  );
  assert.equal(duplicates, 2);
});

test("importSummary counts what was imported and skipped", () => {
  assert.deepEqual(importSummary({ added: [command("a", "A", "bash", "x")], invalid: 0, duplicates: 0 }), {
    message: "Imported 1 command",
    detail: "",
  });
  assert.deepEqual(
    importSummary({ added: [command("a", "A", "bash", "x", { runAsAdmin: true })], invalid: 2, duplicates: 1 }),
    {
      message: "Imported 1 command",
      detail:
        "1 command already in the list.\n2 commands skipped: missing name, script or interpreter.\n1 command run as administrator. Check the scripts before running them.",
    },
  );
  assert.equal(importSummary({ added: [], invalid: 0, duplicates: 0 }).message, "Nothing to import");
});
