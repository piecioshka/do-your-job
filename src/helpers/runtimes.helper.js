const OSASCRIPT = "/usr/bin/osascript";

const COMMANDS = {
  bash: "/bin/bash",
  zsh: "/bin/zsh",
  sh: "/bin/sh",
  fish: "fish",
  applescript: OSASCRIPT,
  jxa: OSASCRIPT,
  python3: "python3",
  node: "node",
};

const EXTENSIONS = {
  bash: ".sh",
  zsh: ".sh",
  sh: ".sh",
  fish: ".fish",
  applescript: ".applescript",
  jxa: ".js",
  node: ".js",
  python3: ".py",
  custom: ".sh",
};

function invocation(cmd, file) {
  if (cmd.runtime === "custom") return { command: cmd.interpreter, args: [file] };
  const command = COMMANDS[cmd.runtime];
  if (!command) throw new TypeError(`Unknown runtime: ${cmd.runtime}`);
  if (cmd.runtime === "jxa") return { command, args: ["-l", "JavaScript", file] };
  return { command, args: [file] };
}

function scriptExtension(runtime) {
  return EXTENSIONS[runtime] || ".sh";
}

module.exports = { invocation, scriptExtension };
