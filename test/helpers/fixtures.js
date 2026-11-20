/** A valid saved command; `overrides` replace any field. */
function makeCommand(overrides = {}) {
  return { id: "1", name: "x", runtime: "bash", interpreter: "", script: "ls", runAsAdmin: false, ...overrides };
}

module.exports = { makeCommand };
