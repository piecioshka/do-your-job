const { test } = require("node:test");
const assert = require("node:assert/strict");
const { invocation, scriptExtension } = require("../src/helpers/runtimes.helper");
const { makeCommand } = require("./helpers/fixtures");

const make = (runtime, interpreter = "") => makeCommand({ runtime, interpreter, script: "s" });

test("invocation maps every runtime", () => {
  const f = "/p/s";
  assert.deepEqual(invocation(make("bash"), f), { command: "/bin/bash", args: [f] });
  assert.deepEqual(invocation(make("zsh"), f), { command: "/bin/zsh", args: [f] });
  assert.deepEqual(invocation(make("sh"), f), { command: "/bin/sh", args: [f] });
  assert.deepEqual(invocation(make("fish"), f), { command: "fish", args: [f] });
  assert.deepEqual(invocation(make("applescript"), f), { command: "/usr/bin/osascript", args: [f] });
  assert.deepEqual(invocation(make("jxa"), f), { command: "/usr/bin/osascript", args: ["-l", "JavaScript", f] });
  assert.deepEqual(invocation(make("python3"), f), { command: "python3", args: [f] });
  assert.deepEqual(invocation(make("node"), f), { command: "node", args: [f] });
  assert.deepEqual(invocation(make("custom", "/opt/x/run"), f), { command: "/opt/x/run", args: [f] });
});

test("invocation throws on unknown runtime", () => {
  assert.throws(() => invocation(make("ruby"), "/p"), { name: "TypeError", message: "Unknown runtime: ruby" });
});

test("scriptExtension", () => {
  assert.equal(scriptExtension("bash"), ".sh");
  assert.equal(scriptExtension("zsh"), ".sh");
  assert.equal(scriptExtension("sh"), ".sh");
  assert.equal(scriptExtension("fish"), ".fish");
  assert.equal(scriptExtension("applescript"), ".applescript");
  assert.equal(scriptExtension("jxa"), ".js");
  assert.equal(scriptExtension("node"), ".js");
  assert.equal(scriptExtension("python3"), ".py");
  assert.equal(scriptExtension("custom"), ".sh");
});
