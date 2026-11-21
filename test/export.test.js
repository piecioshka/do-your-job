const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createZip } = require("../src/helpers/zip.helper");
const { exportEntries, exportFileName, safeFileName } = require("../src/helpers/export.helper");
const { tmpDir } = require("./helpers/tmp-dir");

const command = (id, name, runtime, script) => ({ id, name, runtime, interpreter: "", script, runAsAdmin: false });

test("safeFileName drops path separators and keeps letters and emoji", () => {
  assert.equal(safeFileName("Wyłącz usypianie 💼"), "Wyłącz usypianie 💼");
  assert.equal(safeFileName("a/b:c\\d"), "a-b-c-d");
  assert.equal(safeFileName("../x"), "-x");
  assert.equal(safeFileName("   "), "command");
});

test("exportEntries names files by runtime, numbers repeats and adds commands.json", () => {
  const list = [
    command("1", "Status", "bash", "echo 1"),
    command("2", "Status", "zsh", "echo 2"),
    command("3", "Notify", "applescript", 'display notification "x"'),
    command("4", "Calc", "python3", "print(1)"),
  ];
  const entries = exportEntries(list);
  assert.deepEqual(
    entries.map((entry) => [entry.name, entry.mode]),
    [
      ["Status.sh", 0o755],
      ["Status (2).sh", 0o755],
      ["Notify.applescript", 0o644],
      ["Calc.py", 0o644],
      ["commands.json", undefined],
    ],
  );
  assert.deepEqual(JSON.parse(entries.at(-1).data), list);
});

test("exportFileName uses the local date", () => {
  assert.equal(exportFileName(new Date(2026, 10, 21, 9, 5)), "do-your-job-scripts-2026-11-21.zip");
});

test("createZip writes an archive that unzip reads back with names, content and modes", (t) => {
  const dir = tmpDir(t, "export");
  const zip = path.join(dir, "out.zip");
  const entries = exportEntries([command("1", "Wyłącz usypianie 💼", "bash", "#!/bin/bash\npmset -g\n")]);
  fs.writeFileSync(zip, createZip(entries));
  const target = path.join(dir, "out");
  execFileSync("/usr/bin/unzip", ["-q", zip, "-d", target]);
  const script = path.join(target, "Wyłącz usypianie 💼.sh");
  assert.equal(fs.readFileSync(script, "utf8"), "#!/bin/bash\npmset -g\n");
  assert.equal(fs.statSync(script).mode & 0o777, 0o755);
  assert.equal(JSON.parse(fs.readFileSync(path.join(target, "commands.json"), "utf8"))[0].id, "1");
  execFileSync("/usr/bin/unzip", ["-tq", zip]);
});
