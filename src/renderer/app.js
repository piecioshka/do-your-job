"use strict";

/** A desktop app is not a web page: Tab does not move between controls. */
function disableTabNavigation() {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
    }
  });
}

/** `#/commands/<id>` becomes `{ page: "command-edit", nav: "commands", id }`; `#/history?command=<id>` filters. */
function parseRoute() {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const [first, second] = path.split("/");
  if (first === "settings") return { page: "settings", nav: "settings" };
  if (first === "history") {
    if (second) return { page: "history-detail", nav: "history", id: second };
    return { page: "history", nav: "history", commandId: new URLSearchParams(query).get("command") };
  }
  if (first === "commands" && second) {
    return { page: "command-edit", nav: "commands", id: second === "new" ? null : second };
  }
  return { page: "commands", nav: "commands" };
}

let route = parseRoute();
let editView = null;

function pageElement() {
  return document.querySelector(`[data-page="${route.page}"]`);
}

function showRoute() {
  for (const page of document.querySelectorAll("[data-page]")) {
    page.hidden = page.dataset.page !== route.page;
  }
  for (const link of document.querySelectorAll("[data-route]")) {
    const active = link.dataset.route === route.nav;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

async function renderPage() {
  const page = pageElement();
  editView = null;
  if (route.page === "commands") await window.views.renderCommands(page);
  else if (route.page === "command-edit") editView = await window.views.renderCommandEdit(page, route.id);
  else if (route.page === "history") await window.views.renderHistory(page, route.commandId);
  else if (route.page === "history-detail") await window.views.renderHistoryDetail(page, route.id);
  else if (route.page === "settings") await renderSettings();
}

let currentHash = location.hash;

function render() {
  // An edit form with unsaved changes keeps the window on it: undo the hash change without another event.
  if (route.page === "command-edit" && location.hash !== currentHash && editView && !editView.canLeave()) {
    history.replaceState(null, "", currentHash);
    return;
  }
  currentHash = location.hash;
  route = parseRoute();
  showRoute();
  renderPage();
}

function locationRow({ path, display }) {
  const item = document.createElement("li");
  item.className = "location";
  const label = document.createElement("span");
  label.className = "location-path";
  label.textContent = display;
  label.title = display;
  const button = document.createElement("button");
  button.className = "button";
  button.type = "button";
  button.textContent = "Show in Finder";
  button.addEventListener("click", () => window.app.revealLocation(path));
  item.append(label, button);
  return item;
}

async function renderLocations() {
  const list = document.getElementById("locations");
  const rows = (await window.app.locations()).map(locationRow);
  list.replaceChildren(...rows);
}

async function renderLoginItem(available) {
  const checkbox = document.getElementById("login-item");
  document.getElementById("login-item-note").hidden = available;
  checkbox.disabled = !available;
  checkbox.checked = available ? await window.app.loginItem.get() : false;
}

async function renderSettings() {
  const info = await window.views.appInfo();
  await Promise.all([renderLocations(), renderLoginItem(info.canUninstall)]);
}

async function renderInfo() {
  const info = await window.views.appInfo();
  // The version always carries the `v` prefix, in the top bar and in About.
  const version = `v${info.version}`;
  document.getElementById("app-version").textContent = version;
  document.getElementById("about-version").textContent = version;
  document.getElementById("about-build").textContent = info.build ?? "Unknown";
  const button = document.getElementById("uninstall");
  button.disabled = !info.canUninstall;
  document.getElementById("uninstall-note").hidden = info.canUninstall;
  button.addEventListener("click", () => window.app.uninstall());
}

disableTabNavigation();
window.addEventListener("hashchange", render);
document.getElementById("login-item").addEventListener("change", async (event) => {
  event.target.checked = await window.app.loginItem.set(event.target.checked);
});
window.app.commands.onChanged(() => {
  if (route.page === "commands") renderPage();
  else if (route.page === "command-edit") editView?.refresh();
});
window.app.history.onChanged(() => {
  if (route.page === "history") renderPage();
});
render();
renderInfo();
