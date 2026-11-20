"use strict";

(() => {
  const { el, button, setRunning, commandsMeta } = window.views;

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

    const script = el("textarea", "script");
    script.rows = 12;
    script.value = command.script;
    script.spellcheck = false;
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
      hint.hidden = admin.checked || !sudoPattern.test(script.value);
    };
    for (const node of [runtime, script, admin]) node.addEventListener("input", syncForm);
    syncForm();

    const save = button("Save", "button button-primary");
    save.addEventListener("click", async () => {
      // Disabled while saving, so a double click cannot create the command twice.
      if (save.disabled) return;
      save.disabled = true;
      try {
        const result = await window.app.commands.save({
          id: saved?.id,
          name: name.value,
          runtime: runtime.value,
          interpreter: interpreter.value,
          script: script.value,
          runAsAdmin: admin.checked,
        });
        if (result.ok) {
          location.hash = "#/commands";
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
    if (saved) {
      runNow = button("Run now");
      setRunning(runNow, runningIds.includes(saved.id), "Run now");
      runNow.addEventListener("click", () => window.app.commands.run(saved.id));
      const duplicate = button("Duplicate");
      duplicate.addEventListener("click", async () => {
        if (duplicate.disabled) return;
        duplicate.disabled = true;
        try {
          const copy = await window.app.commands.duplicate(saved.id);
          if (copy) location.hash = `#/commands/${copy.id}`;
        } finally {
          duplicate.disabled = false;
        }
      });
      const remove = button("Delete…", "button button-danger");
      remove.addEventListener("click", async () => {
        if (await window.app.commands.delete(saved.id)) location.hash = "#/commands";
      });
      actions.append(runNow, duplicate, remove);
    }
    const cancel = button("Cancel");
    cancel.addEventListener("click", () => {
      location.hash = "#/commands";
    });
    actions.append(cancel);

    const form = el("div", "form");
    form.append(
      field("Name", name),
      field("Runtime", runtime),
      interpreterField,
      field("Script", script),
      hint,
      adminLabel,
      errors,
      actions,
    );
    page.replaceChildren(title, form);

    return {
      async refresh() {
        if (!runNow) return;
        setRunning(runNow, (await window.app.commands.running()).includes(saved.id), "Run now");
      },
    };
  }

  window.views.renderCommandEdit = renderCommandEdit;
})();
