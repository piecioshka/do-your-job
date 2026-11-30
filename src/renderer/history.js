"use strict";

(() => {
  const { el, button, formatDateTime, formatDuration, commandsMeta } = window.views;

  /** `run.label` comes from the main process (`runLabel`). */
  function resultCell(run) {
    return el("span", `result result-${run.status}`, run.label);
  }

  function headerRow(labels) {
    const row = el("tr");
    row.append(...labels.map((label) => el("th", "", label)));
    return row;
  }

  /** "Runs of <name>" with a way back to every run; `name` falls back to the id of a deleted command. */
  function filterNote(name) {
    const note = el("div", "filter-note");
    const all = button("Show all");
    all.addEventListener("click", () => {
      location.hash = "#/history";
    });
    note.append(el("span", "muted", `Runs of "${name}"`), all);
    return note;
  }

  /** Every run, or only the runs of `commandId` when the list is filtered. */
  async function renderHistory(page, commandId = null) {
    const all = await window.app.history.list();
    const runs = commandId ? all.filter((run) => run.commandId === commandId) : all;
    const header = el("div", "page-header");
    header.append(el("h2", "page-title", "History"));
    if (runs.length > 0) {
      const clear = button("Clear history", "button button-danger");
      clear.title = commandId ? "Delete the runs of this command" : "Delete every run";
      clear.addEventListener("click", () => window.app.history.clear(commandId));
      const actions = el("div", "page-header-actions");
      actions.append(clear);
      header.append(actions);
    }
    const intro = [header];
    if (commandId) {
      const commands = await window.app.commands.list();
      const name = commands.find((item) => item.id === commandId)?.name ?? runs[0]?.commandName ?? commandId;
      intro.push(filterNote(name));
    }
    if (runs.length === 0) {
      const empty = commandId ? "This command has not run yet." : "Nothing has run yet.";
      page.replaceChildren(...intro, el("p", "muted", empty));
      return;
    }
    const table = el("table", "table");
    const head = el("thead");
    head.append(headerRow(["Command", "Started", "Duration", "Result"]));
    const body = el("tbody");
    for (const run of runs) {
      const row = el("tr", "table-row");
      const name = el("td", "cell-name", run.commandName);
      name.title = run.commandName;
      const result = el("td");
      result.append(resultCell(run));
      row.append(
        name,
        el("td", "", formatDateTime(run.startedAt)),
        el("td", "", formatDuration(run.durationMs)),
        result,
      );
      row.addEventListener("click", () => {
        location.hash = `#/history/${run.id}`;
      });
      body.append(row);
    }
    table.append(head, body);
    page.replaceChildren(...intro, table);
  }

  function outputSection(label, text) {
    const section = el("section", "output-section");
    section.append(el("h3", "settings-heading", label));
    section.append(el("pre", "output", text));
    return section;
  }

  /** "bash", "bash · admin", or the interpreter path of a custom runtime. */
  function runtimeText(run, runtimes) {
    if (!run.runtime) return "";
    const label =
      run.runtime === "custom" && run.interpreter
        ? run.interpreter
        : (runtimes.find((item) => item.id === run.runtime)?.label ?? run.runtime);
    return run.runAsAdmin ? `${label} · admin` : label;
  }

  async function renderHistoryDetail(page, id) {
    const [details, meta] = await Promise.all([window.app.history.get(id), commandsMeta()]);
    const back = button("Back to history");
    back.addEventListener("click", () => {
      location.hash = "#/history";
    });
    if (!details) {
      page.replaceChildren(el("h2", "page-title", "Run not found"), back);
      return;
    }
    const { run, script, stdout, stderr } = details;
    const title = el("h2", "page-title", run.commandName);
    const facts = el("dl", "about");
    const result = el("dd", "about-value");
    result.append(resultCell(run));
    facts.append(
      el("dt", "about-label", "Started"),
      el("dd", "about-value", formatDateTime(run.startedAt)),
      el("dt", "about-label", "Duration"),
      el("dd", "about-value", formatDuration(run.durationMs)),
      el("dt", "about-label", "Result"),
      result,
    );
    const runtime = runtimeText(run, meta.runtimes);
    if (runtime) facts.append(el("dt", "about-label", "Runtime"), el("dd", "about-value", runtime));
    const children = [title, facts, outputSection("Output", stdout || "(no output)")];
    if (stderr) children.push(outputSection("Errors", stderr));
    // Older runs were stored without their script.
    if (script) children.push(outputSection("Script", script));
    const actions = el("div", "actions");
    actions.append(back);
    children.push(actions);
    page.replaceChildren(...children);
  }

  window.views.renderHistory = renderHistory;
  window.views.renderHistoryDetail = renderHistoryDetail;
})();
