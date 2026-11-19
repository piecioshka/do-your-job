const SEPARATOR = { type: "separator" };

/** Plain description of the tray menu; the tray feature turns it into a native menu. */
function trayMenuItems({ commands, running }) {
  const runningSet = new Set(running);
  const commandItems =
    commands.length === 0
      ? [{ type: "command", id: null, label: "No commands yet", enabled: false }]
      : commands.map((cmd) =>
          runningSet.has(cmd.id)
            ? { type: "command", id: cmd.id, label: `${cmd.name} (running…)`, enabled: false }
            : { type: "command", id: cmd.id, label: cmd.name, enabled: true },
        );
  const stopItems = commands
    .filter((cmd) => runningSet.has(cmd.id))
    .map((cmd) => ({ type: "stop", id: cmd.id, label: `Stop "${cmd.name}"` }));
  return [
    ...commandItems,
    ...(stopItems.length > 0 ? [SEPARATOR, ...stopItems] : []),
    SEPARATOR,
    { type: "action", action: "manage", label: "Manage commands…" },
    { type: "action", action: "history", label: "History…" },
    { type: "action", action: "settings", label: "Settings…" },
    SEPARATOR,
    { role: "about" },
    { role: "quit" },
  ];
}

module.exports = { trayMenuItems };
