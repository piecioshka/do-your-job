const { normalizeCommand } = require("./commands.helper");

const SLEEP_ON = 'echo "Sleep lock is on: the Mac will not sleep"';
const SLEEP_OFF = 'echo "Sleep lock is off: the Mac sleeps normally"';

/** The commands a fresh install starts with, grouped by area: power, then network. */
const DEFAULT_COMMANDS = [
  {
    name: "Show sleep lock status",
    runtime: "bash",
    script: `if pmset -g | grep -q 'SleepDisabled[[:space:]]*1'; then\n  ${SLEEP_ON}\nelse\n  ${SLEEP_OFF}\nfi`,
  },
  {
    name: "Prevent sleep",
    runtime: "bash",
    script: `pmset -a disablesleep 1\n${SLEEP_ON}`,
    runAsAdmin: true,
  },
  {
    name: "Allow sleep",
    runtime: "bash",
    script: `pmset -a disablesleep 0\n${SLEEP_OFF}`,
    runAsAdmin: true,
  },
  {
    name: "Keep awake for 1 hour",
    runtime: "bash",
    script: 'caffeinate -di -t 3600\necho "The Mac can sleep again"',
  },
  {
    name: "Lock screen",
    runtime: "bash",
    script: "pmset displaysleepnow",
  },
  {
    name: "Show battery status",
    runtime: "bash",
    script: [
      'battery=$(pmset -g batt | grep -E "InternalBattery" | sed -E "s/.*\\)[[:space:]]*//; s/ present: true//; s/; 0:00 remaining//")',
      'echo "${battery:-This Mac has no battery}"',
    ].join("\n"),
  },
  {
    name: "Show IP addresses",
    runtime: "bash",
    script: [
      "local=$(ipconfig getifaddr en0 || ipconfig getifaddr en1)",
      "public=$(curl -fsS --max-time 5 https://api.ipify.org)",
      'echo "Local ${local:-none}, public ${public:-unknown}"',
    ].join("\n"),
  },
  {
    name: "Flush DNS cache",
    runtime: "bash",
    script: 'dscacheutil -flushcache\nkillall -HUP mDNSResponder\necho "DNS cache flushed"',
    runAsAdmin: true,
  },
];

/** Fresh copies of the default commands, each with its own id. */
function defaultCommands() {
  return DEFAULT_COMMANDS.map((item) => normalizeCommand(item));
}

module.exports = { DEFAULT_COMMANDS, defaultCommands };
