"use strict";

(() => {
  const { el } = window.views;
  const INDENT = "  ";

  /**
   * A plain textarea over a highlighted copy of its text: typing, undo and selection stay native,
   * Prism only paints the layer underneath. `language` is a Prism grammar name or null for plain text.
   */
  function createCodeEditor({ value, language = null, rows = 12 }) {
    const root = el("div", "code-editor");
    const layer = el("pre", "code-layer");
    layer.setAttribute("aria-hidden", "true");
    const code = el("code");
    layer.append(code);

    const textarea = el("textarea", "code-input");
    textarea.rows = rows;
    textarea.wrap = "off";
    textarea.spellcheck = false;
    textarea.autocomplete = "off";
    textarea.setAttribute("autocapitalize", "off");
    textarea.value = value;

    let grammarName; // undefined until the first setLanguage, so that call always paints
    const paint = () => {
      // A trailing newline needs a character after it, or the layer ends one line short of the textarea.
      const text = textarea.value + " ";
      const grammar = grammarName ? window.Prism?.languages[grammarName] : null;
      if (grammar) code.innerHTML = window.Prism.highlight(text, grammar, grammarName);
      else code.textContent = text;
    };
    const syncScroll = () => {
      layer.scrollTop = textarea.scrollTop;
      layer.scrollLeft = textarea.scrollLeft;
    };

    textarea.addEventListener("input", () => {
      paint();
      syncScroll();
    });
    textarea.addEventListener("scroll", syncScroll);
    textarea.addEventListener("keydown", (event) => {
      if (event.key !== "Tab" || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      // insertText keeps the change on the native undo stack and fires `input`.
      document.execCommand("insertText", false, INDENT);
    });

    root.append(layer, textarea);
    const setLanguage = (name) => {
      if (name === grammarName) return;
      grammarName = name;
      paint();
    };
    setLanguage(language);
    return { root, textarea, setLanguage };
  }

  window.views.createCodeEditor = createCodeEditor;
})();
