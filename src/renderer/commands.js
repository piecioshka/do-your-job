"use strict";

(() => {
  const { el, button, setRunning, commandsMeta } = window.views;

  function runtimeLabel(command, runtimes) {
    const runtime = runtimes.find((item) => item.id === command.runtime);
    return runtime ? runtime.label : command.runtime;
  }

  function commandRow(command, { runtimes, running }) {
    const row = el("li", "command-row");
    row.draggable = true;
    row.dataset.id = command.id;
    row.append(el("span", "drag-handle", "⋮⋮"));

    const name = el("span", "command-name", command.name);
    name.title = command.name;
    row.append(name, el("span", "badge", runtimeLabel(command, runtimes)));
    if (command.runAsAdmin) row.append(el("span", "badge badge-admin", "admin"));

    const run = button("Run");
    run.classList.add("command-run");
    setRunning(run, running.has(command.id), "Run");
    run.addEventListener("click", (event) => {
      event.stopPropagation();
      window.app.commands.run(command.id);
    });
    const history = button("History");
    history.classList.add("command-history");
    history.addEventListener("click", (event) => {
      event.stopPropagation();
      location.hash = `#/history?command=${encodeURIComponent(command.id)}`;
    });
    row.append(history, run);
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      window.app.commands.contextMenu(command.id);
    });
    row.addEventListener("click", () => {
      location.hash = `#/commands/${command.id}`;
    });
    return row;
  }

  /** Drag and drop on rows: the row under the pointer decides where the dragged row lands. */
  function enableReorder(list) {
    let dragged = null;
    const clearMarks = () => {
      for (const row of list.children) row.classList.remove("drop-before", "drop-after");
    };
    list.addEventListener("dragstart", (event) => {
      dragged = event.target.closest(".command-row");
      if (!dragged) return;
      event.dataTransfer.effectAllowed = "move";
      dragged.classList.add("is-dragging");
    });
    list.addEventListener("dragover", (event) => {
      const row = event.target.closest(".command-row");
      if (!dragged || !row || row === dragged) return;
      event.preventDefault();
      const box = row.getBoundingClientRect();
      const after = event.clientY > box.top + box.height / 2;
      clearMarks();
      row.classList.add(after ? "drop-after" : "drop-before");
    });
    list.addEventListener("drop", (event) => {
      const row = event.target.closest(".command-row");
      if (!dragged || !row || row === dragged) return;
      event.preventDefault();
      if (row.classList.contains("drop-after")) row.after(dragged);
      else row.before(dragged);
      clearMarks();
      window.app.commands.reorder([...list.children].map((item) => item.dataset.id));
    });
    list.addEventListener("dragend", () => {
      dragged?.classList.remove("is-dragging");
      dragged = null;
      clearMarks();
    });
  }

  /** On click runs `work` with the button disabled and labeled `busyLabel`, then restores it. */
  function whileBusy(node, busyLabel, work) {
    node.addEventListener("click", async () => {
      if (node.disabled) return;
      const idleLabel = node.textContent;
      node.disabled = true;
      node.textContent = busyLabel;
      node.setAttribute("aria-busy", "true");
      try {
        await work();
      } finally {
        node.disabled = false;
        node.textContent = idleLabel;
        node.removeAttribute("aria-busy");
      }
    });
  }

  async function renderCommands(page) {
    const [commands, meta, runningIds] = await Promise.all([
      window.app.commands.list(),
      commandsMeta(),
      window.app.commands.running(),
    ]);
    const running = new Set(runningIds);

    const header = el("div", "page-header");
    header.append(el("h2", "page-title", "Commands"));
    const add = button("Add command", "button button-primary");
    add.addEventListener("click", () => {
      location.hash = "#/commands/new";
    });
    const exportButton = button("Export…");
    exportButton.disabled = commands.length === 0;
    exportButton.title = "Save all scripts to a zip file";
    whileBusy(exportButton, "Exporting…", () => window.app.commands.export());
    const importButton = button("Import…");
    importButton.title = "Add scripts from a zip file";
    whileBusy(importButton, "Importing…", () => window.app.commands.import());
    const headerActions = el("div", "page-header-actions");
    headerActions.append(importButton, exportButton, add);
    header.append(headerActions);

    const children = [header];
    if (commands.length === 0) {
      children.push(el("p", "muted", "No commands yet. Add one to see it in the menu bar."));
    } else {
      const list = el("ul", "command-list");
      list.append(...commands.map((command) => commandRow(command, { runtimes: meta.runtimes, running })));
      enableReorder(list);
      children.push(list);
    }
    page.replaceChildren(...children);
  }

  window.views.renderCommands = renderCommands;
})();
