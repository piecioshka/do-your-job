"use strict";

/** Creates an element with an optional class and text; the renderer has no framework. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, className = "button") {
  const node = el("button", className, label);
  node.type = "button";
  return node;
}

/** Run buttons keep their verb while working: "Run" becomes "Running…". */
function setRunning(node, running, idleLabel) {
  node.textContent = running ? "Running…" : idleLabel;
  node.disabled = running;
  if (running) node.setAttribute("aria-busy", "true");
  else node.removeAttribute("aria-busy");
}

const pad = (value) => String(value).padStart(2, "0");

/** `YYYY-MM-DD HH:mm`, local time, 24 h. */
function formatDateTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** `0.4 s`, `12 s`, `3 min 5 s`. */
function formatDuration(ms) {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 1) return `${seconds.toFixed(1)} s`;
  if (seconds < 60) return `${Math.floor(seconds)} s`;
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)} min ${whole % 60} s`;
}

/** Calls `load` once and hands every caller the same promise. */
function once(load) {
  let promise = null;
  return () => (promise ??= load());
}

// Neither changes while the app runs, so every view shares one request.
const appInfo = once(() => window.app.info());
const commandsMeta = once(() => window.app.commands.meta());

window.views = Object.assign(window.views || {}, {
  el,
  button,
  setRunning,
  formatDateTime,
  formatDuration,
  appInfo,
  commandsMeta,
});
