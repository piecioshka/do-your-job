"use strict";

(() => {
  const { el, button, formatDateTime, formatDuration } = window.views;

  function resultLabel(run) {
    if (run.status === "done") return "Done";
    if (run.status === "stopped") return "Stopped";
    if (run.exitCode !== null && run.exitCode !== undefined) return `Failed (exit ${run.exitCode})`;
    return run.signal ? `Failed (signal ${run.signal})` : "Failed";
  }

  function resultCell(run) {
    return el("span", `result result-${run.status}`, resultLabel(run));
  }

  function headerRow(labels) {
    const row = el("tr");
    row.append(...labels.map((label) => el("th", "", label)));
    return row;
  }

  async function renderHistory(page) {
    const runs = await window.app.history.list();
    const title = el("h2", "page-title", "History");
    if (runs.length === 0) {
      page.replaceChildren(title, el("p", "muted", "Nothing has run yet."));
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
    page.replaceChildren(title, table);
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
