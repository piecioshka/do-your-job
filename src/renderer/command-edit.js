"use strict";

(() => {
  const { el, button, setRunning, commandsMeta, createCodeEditor } = window.views;

  function field(label, control, extraClass = "") {
    const wrapper = el("label", `field ${extraClass}`.trim());
    wrapper.append(el("span", "field-label", label), control);
    return wrapper;
  }

  function input(value) {
    const node = el("input", "input");
    node.type = "text";
    node.value = value;
    node.spellcheck = false;
    return node;
  }

  /** The edit form; `id` is a saved command's id, or null for a new one. Returns an updater for the Run now button. */
  async function renderCommandEdit(page, id) {
    const [commands, meta, runningIds] = await Promise.all([
      window.app.commands.list(),
      commandsMeta(),
      window.app.commands.running(),
    ]);
    const saved = id ? commands.find((item) => item.id === id) : null;
    if (id && !saved) {
      location.hash = "#/commands";
      return null;
    }
    const command = saved ?? { name: "", runtime: "bash", interpreter: "", script: "", runAsAdmin: false };
    const sudoPattern = new RegExp(meta.sudoPattern.source, meta.sudoPattern.flags);

    const title = el("h2", "page-title", saved ? "Edit command" : "New command");
    const name = input(command.name);
    const runtime = el("select", "select");
    for (const item of meta.runtimes) {
      const option = el("option", "", item.label);
      option.value = item.id;
      runtime.append(option);
    }
    runtime.value = command.runtime;
    const interpreter = input(command.interpreter);
    interpreter.placeholder = "/absolute/path/to/interpreter";
    const interpreterField = field("Interpreter path", interpreter);

    const highlightOf = (id) => meta.runtimes.find((item) => item.id === id)?.highlight ?? null;
    const editor = createCodeEditor({ value: command.script, language: highlightOf(command.runtime) });
    const script = editor.textarea;
    const admin = el("input");
    admin.type = "checkbox";
    admin.checked = command.runAsAdmin;
    const adminLabel = el("label", "check");
    adminLabel.append(admin, el("span", "", "Run as administrator"));

    const hint = el("p", "hint", meta.sudoHint);
    const errors = el("ul", "errors");
    errors.setAttribute("role", "alert");

    const syncForm = () => {
      interpreterField.hidden = runtime.value !== "custom";
      editor.setLanguage(highlightOf(runtime.value));
      hint.hidden = admin.checked || !sudoPattern.test(script.value);
    };
    for (const node of [runtime, script, admin]) node.addEventListener("input", syncForm);
    syncForm();

    // Leaving with unsaved changes is blocked; only Save, Discard or Delete leave on purpose.
    const values = () => ({
      name: name.value,
      runtime: runtime.value,
      interpreter: interpreter.value,
      script: script.value,
      runAsAdmin: admin.checked,
    });
    const initial = JSON.stringify(values());
    const isDirty = () => JSON.stringify(values()) !== initial;
    let leaving = false;
    const leave = (hash) => {
      leaving = true;
      location.hash = hash;
    };
    const blocked = el("p", "hint", "Save or discard your changes first.");
    blocked.setAttribute("role", "alert");
    blocked.hidden = true;

    const save = button("Save", "button button-primary");
    save.addEventListener("click", async () => {
      // Disabled while saving, so a double click cannot create the command twice.
      if (save.disabled) return;
      save.disabled = true;
      try {
        const result = await window.app.commands.save({ id: saved?.id, ...values() });
        if (result.ok) {
          leave("#/commands");
          return;
        }
        errors.replaceChildren(...result.errors.map((message) => el("li", "", message)));
      } finally {
        save.disabled = false;
      }
    });

    const actions = el("div", "actions");
    actions.append(save);
    let runNow = null;
    let duplicateButton = null;
    if (saved) {
      runNow = button("Run now");
      setRunning(runNow, runningIds.includes(saved.id), "Run now");
      runNow.addEventListener("click", () => window.app.commands.run(saved.id));
      const duplicate = button("Duplicate");
      duplicateButton = duplicate;
      duplicate.addEventListener("click", async () => {
        if (duplicate.disabled) return;
        duplicate.disabled = true;
        try {
          const copy = await window.app.commands.duplicate(saved.id);
          if (copy) leave(`#/commands/${copy.id}`);
        } finally {
          duplicate.disabled = false;
        }
      });
      const remove = button("Delete…", "button button-danger");
      remove.addEventListener("click", async () => {
        if (await window.app.commands.delete(saved.id)) leave("#/commands");
      });
      actions.append(runNow, duplicate, remove);
    }
    const discard = button("Discard");
    discard.addEventListener("click", () => leave("#/commands"));
    actions.append(discard);

    // Run now and Duplicate act on the saved version, so they wait until the edits are saved or discarded.
    let running = saved ? runningIds.includes(saved.id) : false;
    const syncActions = () => {
      const dirty = isDirty();
      if (runNow) {
        setRunning(runNow, running, "Run now");
        if (dirty) runNow.disabled = true;
      }
      if (duplicateButton) duplicateButton.disabled = dirty;
      if (!dirty) blocked.hidden = true;
    };
    for (const node of [name, runtime, interpreter, script, admin]) node.addEventListener("input", syncActions);

    const form = el("div", "form");
    form.append(
      field("Name", name),
      field("Runtime", runtime),
      interpreterField,
      field("Script", editor.root),
      hint,
      adminLabel,
      errors,
      blocked,
      actions,
    );
    page.replaceChildren(title, form);

    syncActions();

    return {
      async refresh() {
        if (!saved) return;
        running = (await window.app.commands.running()).includes(saved.id);
        syncActions();
      },
      /** False (and shows why) while there are unsaved changes. */
      canLeave() {
        if (leaving || !isDirty()) return true;
        blocked.hidden = false;
        return false;
      },
    };
  }

  window.views.renderCommandEdit = renderCommandEdit;
})();
