"use strict";

(() => {
  const { el, button, formatDateTime, formatDuration } = window.views;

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
    const title = el("h2", "page-title", "History");
    const intro = [title];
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

  async function renderHistoryDetail(page, id) {
    const details = await window.app.history.get(id);
    const back = button("Back to history");
    back.addEventListener("click", () => {
      location.hash = "#/history";
    });
    if (!details) {
      page.replaceChildren(el("h2", "page-title", "Run not found"), back);
      return;
    }
    const { run, stdout, stderr } = details;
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
    const children = [title, facts, outputSection("Output", stdout || "(no output)")];
    if (stderr) children.push(outputSection("Errors", stderr));
    const actions = el("div", "actions");
    actions.append(back);
    children.push(actions);
    page.replaceChildren(...children);
  }

  window.views.renderHistory = renderHistory;
  window.views.renderHistoryDetail = renderHistoryDetail;
})();
