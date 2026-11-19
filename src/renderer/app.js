"use strict";

const ROUTES = ["home", "settings"];

/** A desktop app is not a web page: Tab does not move between controls. */
function disableTabNavigation() {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
    }
  });
}

function currentRoute() {
  const route = location.hash.replace(/^#\/?/, "");
  return ROUTES.includes(route) ? route : "home";
}

function render() {
  const route = currentRoute();
  for (const page of document.querySelectorAll("[data-page]")) {
    page.hidden = page.dataset.page !== route;
  }
  for (const link of document.querySelectorAll("[data-route]")) {
    link.classList.toggle("is-active", link.dataset.route === route);
    if (link.dataset.route === route) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  if (route === "settings") {
    renderLocations();
  }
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

async function renderInfo() {
  const info = await window.app.info();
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
render();
renderInfo();
