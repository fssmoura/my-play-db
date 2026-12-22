// Top-right app menu. Behaviour only - all looks live in /css/menu.css.
// To add a pill button, add one entry to PILL_ITEMS; to add a pull-down entry,
// add one to MENU_ITEMS.
//
// The glass is drawn by liquidGL (MIT, WebGPU -> WebGL -> CSS fallback), on
// both the pill and the pull-down. It is a patched copy in /vendor - see the
// note at the top of that file. If it fails to load, the menu still works,
// just without glass.

import { signOut } from "/js/session.js";
import { createSpring } from "/js/spring.js";
import { createOverlayScroll } from "/js/overlay-scroll.js";
import { TYPES, COMMON_TYPES } from "/js/result-types.js";
import {
  BAR_ITEMS,
  buildBottomBar,
  wireBottomBar,
  wireLibraryBar,
} from "/js/bottom-bar.js";
import { trackGlassLenses } from "/js/glass-refresh.js";
import { buildCustomize, wireCustomize } from "/js/customize.js";

const LIQUID_GL_URL = "/vendor/liquidGL.js";
const LIQUID_GL_HELPER_URL =
  "https://cdn.jsdelivr.net/npm/liquid-gl@3.0.0/liquidGL-helper.js";

// Icons: viewBox plus inner markup. "fill" icons are solid, "stroke" icons
// are outlines whose weight is --icon-stroke in menu.css.
function libraryBarIcon(body) {
  return {
    viewBox: "0 0 24 24",
    style: "stroke",
    markup: `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${body}</g>`,
  };
}

const ICONS = {
  back: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M19 11H7.14l3.63-4.36a1 1 0 1 0-1.54-1.28l-5 6a1 1 0 0 0-.09.15c0 .05 0 .08-.07.13A1 1 0 0 0 4 12a1 1 0 0 0 .07.36c0 .05 0 .08.07.13a1 1 0 0 0 .09.15l5 6A1 1 0 0 0 10 19a1 1 0 0 0 .64-.23a1 1 0 0 0 .13-1.41L7.14 13H19a1 1 0 0 0 0-2" />',
  },
  // Filled circle with an x cut out (evenodd), like SF "xmark.circle.fill".
  clear: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path fill-rule="evenodd" d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10s10-4.47 10-10S17.53 2 12 2m5 13.59L15.59 17L12 13.41L8.41 17L7 15.59L10.59 12L7 8.41L8.41 7L12 10.59L15.59 7L17 8.41L13.41 12z" />',
  },
  filter: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M21 3H5a1 1 0 0 0-1 1v2.59c0 .523.213 1.037.583 1.407L10 13.414V21a1 1 0 0 0 1.447.895l4-2c.339-.17.553-.516.553-.895v-5.586l5.417-5.417c.37-.37.583-.884.583-1.407V4a1 1 0 0 0-1-1m-6.707 9.293A1 1 0 0 0 14 13v5.382l-2 1V13a1 1 0 0 0-.293-.707L6 6.59V5h14.001l.002 1.583z" />',
  },
  // Filter pull-down rows: In Library, By Type, Clear all, and the submenu
  // chevron (points right; menu.css turns it down when expanded).
  // A game controller. Draws its own 2 stroke, so it ignores --icon-stroke.
  library: {
    viewBox: "0 0 24 24",
    style: "stroke",
    markup:
      '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="m9 15l-2.968 2.968A2.362 2.362 0 0 1 2 16.298V15l1.357-6.784A4 4 0 0 1 7.279 5h9.442a4 4 0 0 1 3.922 3.216L22 15v1.297a2.362 2.362 0 0 1-4.032 1.67L15 15z" /><path d="m9 5l1 2h4l1-2" /></g>',
  },
  byType: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M11 11V2H2v9m2-2V4h5v5m11-2.5C20 7.9 18.9 9 17.5 9S15 7.9 15 6.5S16.11 4 17.5 4S20 5.11 20 6.5M6.5 14L2 22h9m-3.42-2H5.42l1.08-1.92M22 6.5C22 4 20 2 17.5 2S13 4 13 6.5s2 4.5 4.5 4.5S22 9 22 6.5M19 17v-3h-2v3h-3v2h3v3h2v-3h3v-2Z" />',
  },
  clearAll: {
    viewBox: "0 0 24 24",
    style: "stroke",
    markup:
      '<path stroke-width="2" stroke-linecap="square" d="M4 15v7h16v-7M4 15h16M4 15v-4.5h6V2h4v8.5h6V15m-5 7v-3" />',
  },
  chevron: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup: '<path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" />',
  },
  // Leading to-do circle on each type row; the tick path shows when checked.
  typeCheck: {
    viewBox: "0 0 32 32",
    style: "type",
    markup:
      '<path class="menu-type-circle" d="M29 16a13 13 0 1 1-26 0a13 13 0 0 1 26 0" /><path class="menu-type-tick" d="m11.5 16l3.5 3.5l6-6" />',
  },
  // Save in the Customize drawer.
  confirm: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="m10 15.586l-3.293-3.293l-1.414 1.414L10 18.414l9.707-9.707l-1.414-1.414z" />',
  },
  // Save's look before the Preview tab (moves to the next tab): Back's
  // arrow, mirrored.
  next: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path transform="matrix(-1 0 0 1 24 0)" d="M19 11H7.14l3.63-4.36a1 1 0 1 0-1.54-1.28l-5 6a1 1 0 0 0-.09.15c0 .05 0 .08-.07.13A1 1 0 0 0 4 12a1 1 0 0 0 .07.36c0 .05 0 .08.07.13a1 1 0 0 0 .09.15l5 6A1 1 0 0 0 10 19a1 1 0 0 0 .64-.23a1 1 0 0 0 .13-1.41L7.14 13H19a1 1 0 0 0 0-2" />',
  },
  // Close for the Customize drawer's full-screen image.
  close: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M18.3 5.71 12 12.01l-6.3-6.3-1.41 1.41 6.3 6.3-6.3 6.29 1.41 1.42 6.3-6.3 6.29 6.3 1.42-1.42-6.3-6.29 6.3-6.3z" />',
  },
  // Reset to Defaults in the Customize drawer (counter-clockwise arrow).
  reset: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M12 5V2L7 6l5 4V7c3.31 0 6 2.69 6 6s-2.69 6-6 6s-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8s-3.58-8-8-8" />',
  },
  // Either end of the Customize drawer's image-size slider.
  zoomOut: {
    viewBox: "0 0 1024 1024",
    style: "fill",
    markup:
      '<path d="M637 443H325c-4.4 0-8 3.6-8 8v60c0 4.4 3.6 8 8 8h312c4.4 0 8-3.6 8-8v-60c0-4.4-3.6-8-8-8m284 424L775 721c122.1-148.9 113.6-369.5-26-509c-148-148.1-388.4-148.1-537 0c-148.1 148.6-148.1 389 0 537c139.5 139.6 360.1 148.1 509 26l146 146c3.2 2.8 8.3 2.8 11 0l43-43c2.8-2.7 2.8-7.8 0-11M696 696c-118.8 118.7-311.2 118.7-430 0c-118.7-118.8-118.7-311.2 0-430c118.8-118.7 311.2-118.7 430 0c118.7 118.8 118.7 311.2 0 430" />',
  },
  zoomIn: {
    viewBox: "0 0 1024 1024",
    style: "fill",
    markup:
      '<path d="M637 443H519V309c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v134H325c-4.4 0-8 3.6-8 8v60c0 4.4 3.6 8 8 8h118v134c0 4.4 3.6 8 8 8h60c4.4 0 8-3.6 8-8V519h118c4.4 0 8-3.6 8-8v-60c0-4.4-3.6-8-8-8m284 424L775 721c122.1-148.9 113.6-369.5-26-509c-148-148.1-388.4-148.1-537 0c-148.1 148.6-148.1 389 0 537c139.5 139.6 360.1 148.1 509 26l146 146c3.2 2.8 8.3 2.8 11 0l43-43c2.8-2.7 2.8-7.8 0-11M696 696c-118.8 118.7-311.2 118.7-430 0c-118.7-118.8-118.7-311.2 0-430c118.8-118.7 311.2-118.7 430 0c118.7 118.8 118.7 311.2 0 430" />',
  },
  // Selected-item checkmark in the filter pull-down.
  check: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M9.55 18.2 3.65 12.3l1.4-1.4 4.5 4.5 9.4-9.4 1.4 1.4z" />',
  },
  search: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M10 18a7.95 7.95 0 0 0 4.897-1.688l4.396 4.396l1.414-1.414l-4.396-4.396A7.95 7.95 0 0 0 18 10c0-4.411-3.589-8-8-8s-8 3.589-8 8s3.589 8 8 8m0-14c3.309 0 6 2.691 6 6s-2.691 6-6 6s-6-2.691-6-6s2.691-6 6-6" />',
  },
  profile: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5s-5 2.24-5 5s2.24 5 5 5m0-8c1.65 0 3 1.35 3 3s-1.35 3-3 3s-3-1.35-3-3s1.35-3 3-3M4 22h16c.55 0 1-.45 1-1v-1c0-3.86-3.14-7-7-7h-4c-3.86 0-7 3.14-7 7v1c0 .55.45 1 1 1m6-7h4c2.76 0 5 2.24 5 5H5c0-2.76 2.24-5 5-5" />',
  },
  more: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path fill-rule="evenodd" d="M2 12a2 2 0 1 1 4 0a2 2 0 0 1-4 0m8 0a2 2 0 1 1 4 0a2 2 0 0 1-4 0m8 0a2 2 0 1 1 4 0a2 2 0 0 1-4 0" clip-rule="evenodd" />',
  },
  // Home in the top-left view toggle.
  home: {
    viewBox: "0 0 28 28",
    style: "fill",
    markup:
      '<path d="M12.592 3.495a2.25 2.25 0 0 1 2.816 0l7.75 6.218A2.25 2.25 0 0 1 24 11.468v11.28a2.25 2.25 0 0 1-2.25 2.25h-3a2.25 2.25 0 0 1-2.25-2.25v-6a.75.75 0 0 0-.75-.75h-3.5a.75.75 0 0 0-.75.75v6a2.25 2.25 0 0 1-2.25 2.25h-3A2.25 2.25 0 0 1 4 22.749v-11.28c0-.682.31-1.328.842-1.755zm1.877 1.17a.75.75 0 0 0-.938 0l-7.75 6.218a.75.75 0 0 0-.281.585v11.28c0 .415.336.75.75.75h3a.75.75 0 0 0 .75-.75v-6a2.25 2.25 0 0 1 2.25-2.25h3.5a2.25 2.25 0 0 1 2.25 2.25v6c0 .415.336.75.75.75h3a.75.75 0 0 0 .75-.75v-11.28a.75.75 0 0 0-.28-.585z" />',
  },
  // Bottom toolbar (game page). Draws its own 1.5 stroke, so it ignores
  // --icon-stroke.
  customize: {
    viewBox: "0 0 24 24",
    style: "stroke",
    markup:
      '<g fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5"><path d="M21.82 10.413c.242 1.439.363 2.159-.578 3.52c-.096.14-.345.438-.465.558c-1.167 1.168-2.346 1.168-4.705 1.168h-1.933c-.63 0-.946 0-1.175.055a2.023 2.023 0 0 0-1.511 2.262c.034.236.151.533.386 1.126c.095.243.143.364.175.628c.115.978-.927 2.22-1.898 2.263c-.262.01-.28.007-.313 0a9.93 9.93 0 0 1-5.62-3.55C.738 14.08 1.432 7.712 5.736 4.22S16.323 1.43 19.77 5.793a10.14 10.14 0 0 1 2.05 4.62Z" clip-rule="evenodd" /><path stroke-linecap="round" d="M7.367 7.75h-.125m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0m-.125 8h-.125m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0m4.375-10h-.125m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0m4.375 2h-.125m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0m1.875 4h-.125m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0m-12.625 0h-.125m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0" /></g>',
  },
  signOut: {
    viewBox: "0 0 24 24",
    style: "fill",
    markup:
      '<path d="M9 13h7v-2H9V7l-6 5l6 5z" /><path d="M19 3h-7v2h7v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2" />',
  },
  // Library bar: the lab's sort icons, and Store. Each draws its own 2
  // stroke, so it ignores --icon-stroke.
  sortRecent: libraryBarIcon(
    '<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />',
  ),
  sortTitle: libraryBarIcon(
    '<path d="M4 17l3-10 3 10M5 14h4" /><path d="M14 7h6l-6 10h6" />',
  ),
  sortPlaytime: libraryBarIcon(
    '<path d="M6 3h12M6 21h12M7 3c0 5 10 7 10 18M17 3c0 5-10 7-10 18" />',
  ),
  sortCompletion: libraryBarIcon(
    '<path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6" />',
  ),
  store: libraryBarIcon(
    '<path d="M4 9l1.5-5h13L20 9" /><path d="M4 9h16v11H4z" /><path d="M10 20v-6h4v6" />',
  ),
  lab: {
    viewBox: "0 0 48 48",
    style: "stroke",
    markup:
      '<path d="m10.777 30l7.242-14.961V4h12.01v11.039L37.245 30" /><path d="M7.794 43.673a3.273 3.273 0 0 1-1.52-4.372L10.777 30S18 35 24 30s13.246 0 13.246 0l4.49 9.305A3.273 3.273 0 0 1 38.787 44H9.22c-.494 0-.981-.112-1.426-.327Z" />',
  },
};

// Buttons in the pill, left to right. "opens" is what a button opens: Search
// splits a search pill off the main pill, More opens the pull-down. Profile
// does nothing yet.
const PILL_ITEMS = [
  { id: "search", label: "Search", icon: "search", opens: "search" },
  { id: "profile", label: "Profile", icon: "profile" },
  { id: "more", label: "More", icon: "more", opens: "pull-down" },
];

// Entries in the pull-down opened by "More". Each has either an `href` or an
// `action`; `destructive` gives it the red critical-action look;
// `separatorBefore` starts a new group with a thin divider.
const MENU_ITEMS = [
  { icon: "lab", label: "Switch Environment", href: "/lab/" },
  {
    icon: "signOut",
    label: "Sign Out",
    action: "signOut",
    destructive: true,
    separatorBefore: true,
  },
];

// Owner-specified liquidGL settings, tuned on liquidGL's "Tinted Glass" demo
// card (380px wide). Applied as given, except bevelWidth: liquidGL measures it
// as a fraction of the lens's shorter side, so the same number makes a 4.5px
// rim on that card and a 0.5px one on a 44px pill. fitBevel() rescales it per
// lens so every lens gets the rim the owner saw on the demo card.
// Tune with HELPER = true for liquidGL's live sliders (localhost only).
const BEVEL_REFERENCE_PX = 380;
const GLASS_CONFIG = {
  snapshot: "body",
  // The photo under the glass, in pixels per CSS px. The 8px blur hides
  // any finer detail, so a quarter-size photo looks the same and takes about
  // a sixteenth of the work of the owner's original 2.
  resolution: 0.5,
  refraction: 0.04,
  aberration: 0,
  bevelDepth: 0.06,
  bevelWidth: 0.02,
  frost: 0,
  // Smooth blur in CSS px (vendor patch; replaces the grainy `frost`).
  blur: 8,
  shadow: true,
  specular: true,
  reveal: "fade",
  tilt: false,
  tiltFactor: 5,
  tiltEase: 400,
  draggable: false,
  interaction: "none",
  interactionStrength: 0.5,
  interactionRadius: 0.35,
  interactionViscosity: 0.65,
  magnify: 1.03,
  tint: "rgba(255, 255, 255, 0.06)",
  helper: false,
};

const IS_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
// Off: its panel covers the page. Flip to true while tuning GLASS_CONFIG.
const HELPER = IS_LOCAL && false;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.append(script);
  });
}

function iconSvg(name) {
  const icon = ICONS[name];
  return `<svg class="menu-icon menu-icon-${icon.style}" viewBox="${icon.viewBox}" aria-hidden="true">${icon.markup}</svg>`;
}

function buildPillItem(item) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-item";
  button.title = item.label;
  button.setAttribute("aria-label", item.label);
  button.innerHTML = iconSvg(item.icon);
  if (item.opens) {
    button.dataset.opens = item.opens;
    if (item.opens === "pull-down")
      button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
  }
  // The search button sits in a slot that shrinks to nothing while the
  // search pill is open, so the main pill closes up around Profile and More.
  if (item.opens === "search") {
    const slot = document.createElement("div");
    slot.className = "menu-slot";
    slot.append(button);
    return slot;
  }
  return button;
}

// The second pill: the search icon plus a text field. The pill itself is a
// liquidGL lens, so the contents live in a row inside it (like the main pill).
function buildSearchPill() {
  const pill = document.createElement("div");
  pill.id = "app-search";
  pill.className = "menu-search";

  const row = document.createElement("div");
  row.className = "menu-search-row";

  const icon = document.createElement("span");
  icon.className = "menu-search-icon";
  icon.innerHTML = iconSvg("search");

  const input = document.createElement("input");
  input.className = "menu-search-input";
  input.type = "search";
  input.placeholder = "Search";
  input.setAttribute("aria-label", "Search");
  input.enterKeyHint = "search";
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.setAttribute("autocorrect", "off");
  input.spellcheck = false;

  // Shown only while the field has text (the pill's has-text class).
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "menu-search-clear";
  clear.setAttribute("aria-label", "Clear");
  clear.innerHTML = iconSvg("clear");

  row.append(icon, input, clear);
  pill.append(row);
  return { pill, input, clear };
}

// A glass circle holding one icon button: a lens of its own, with the same
// classes as the main pill (.menu, .menu-row, .menu-item) so size, icon,
// halo, press and focus rules are shared. `className` places it.
function buildCircleButton({ id, className, label, icon }) {
  const circle = document.createElement("div");
  circle.id = id;
  circle.className = `menu ${className}`;

  const row = document.createElement("div");
  row.className = "menu-row";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-item";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = iconSvg(icon);

  row.append(button);
  circle.append(row);
  return { circle, button };
}

// The Back circle at the top left, shown only while the results screen or
// the game page is open.
function buildBackButton() {
  return buildCircleButton({
    id: "app-back",
    className: "menu-back",
    label: "Back",
    icon: "back",
  });
}

// The views on home, as a toggle in a pill at the top left (where Back takes
// over while search or a game is open). `chosen` starts pressed.
const VIEWS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "library", label: "Library", icon: "library" },
];

function buildViewToggle(chosen = VIEWS[0].id) {
  const pill = document.createElement("div");
  pill.id = "app-views";
  pill.className = "menu menu-views";
  pill.setAttribute("role", "group");
  pill.setAttribute("aria-label", "View");

  const row = document.createElement("div");
  row.className = "menu-row";
  for (const view of VIEWS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "menu-item";
    button.dataset.view = view.id;
    button.title = view.label;
    button.setAttribute("aria-label", view.label);
    button.setAttribute("aria-pressed", String(view.id === chosen));
    button.innerHTML = iconSvg(view.icon);
    row.append(button);
  }
  pill.append(row);
  return pill;
}

// Clicking a view shows it (onView) and marks it chosen.
function wireViewToggle(pill, onView) {
  const onClick = (event) => {
    const button = event.target.closest("[data-view]");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    for (const other of pill.querySelectorAll("[data-view]")) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    onView?.(button.dataset.view);
  };
  pill.addEventListener("click", onClick);
  return () => pill.removeEventListener("click", onClick);
}

// A sideways swipe on home drags the neighbouring view in under the finger:
// left brings Library, right brings Home back. Let go past halfway, or with a
// flick, and it goes the rest of the way as if its toggle button were tapped;
// otherwise it springs back. Only with nothing on top (search, a game, an
// open menu), only clearly sideways, and not from the screen's left edge (the
// browser's own back swipe). onDrag(view) is pages.drag.
const SWIPE_SLOP = 10;
const SWIPE_FLICK = 0.4; // px per ms
const EDGE = 20;

function wireViewSwipe(pill, { search, game, onDrag }) {
  let start = null;
  let moving = null;
  let last = null;
  let speed = 0;
  const onStart = (event) => {
    start = null;
    if (moving || event.touches.length !== 1) return;
    if (search.active || game.isOpen || document.querySelector(".is-open")) {
      return;
    }
    if (event.target.closest?.("input, textarea")) return;
    const { clientX: x, clientY: y } = event.touches[0];
    if (x < EDGE) return;
    start = { x, y };
    last = { x, at: event.timeStamp };
    speed = 0;
  };
  const onMove = (event) => {
    if (!start) return;
    if (event.touches.length !== 1) {
      onCancel();
      return;
    }
    const { clientX: x, clientY: y } = event.touches[0];
    const dx = x - start.x;
    const dy = y - start.y;
    if (!moving) {
      if (Math.abs(dx) < SWIPE_SLOP && Math.abs(dy) < SWIPE_SLOP) return;
      const buttons = [...pill.querySelectorAll("[data-view]")];
      const at = buttons.findIndex(
        (b) => b.getAttribute("aria-pressed") === "true",
      );
      const button = buttons[at + (dx < 0 ? 1 : -1)];
      const control =
        Math.abs(dx) >= 1.5 * Math.abs(dy) && button
          ? onDrag?.(button.dataset.view)
          : null;
      if (!control) {
        start = null;
        return;
      }
      moving = { button, control, sign: dx < 0 ? -1 : 1, x };
    }
    if (event.cancelable) event.preventDefault();
    const elapsed = event.timeStamp - last.at;
    if (elapsed > 0) speed = (x - last.x) / elapsed;
    last = { x, at: event.timeStamp };
    moving.control.move(((x - moving.x) * moving.sign) / window.innerWidth);
  };
  const onEnd = (event) => {
    start = null;
    if (!moving) return;
    const { button, control, sign, x } = moving;
    moving = null;
    const { clientX } = event.changedTouches[0];
    const progress = ((clientX - x) * sign) / window.innerWidth;
    const flick = event.timeStamp - last.at < 100 ? speed * sign : 0;
    const keep =
      flick > SWIPE_FLICK || (flick > -SWIPE_FLICK && progress > 0.5);
    control.release(keep);
    if (keep) button.click();
  };
  function onCancel() {
    start = null;
    moving?.control.release(false);
    moving = null;
  }
  document.addEventListener("touchstart", onStart, { passive: true });
  document.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd, { passive: true });
  document.addEventListener("touchcancel", onCancel, { passive: true });
  return () => {
    document.removeEventListener("touchstart", onStart);
    document.removeEventListener("touchmove", onMove);
    document.removeEventListener("touchend", onEnd);
    document.removeEventListener("touchcancel", onCancel);
  };
}

// The filter circle, left of the search pill: a lens like the Back circle
// (same classes, so size, icon, halo, press and focus rules are shared). Its
// width follows --search-t, so it grows out with the search pill. The badge
// shows how many types are selected.
function buildFilterButton() {
  const circle = document.createElement("div");
  circle.id = "app-filter";
  circle.className = "menu menu-filter";

  const row = document.createElement("div");
  row.className = "menu-row";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-item";
  button.title = "Filter";
  button.setAttribute("aria-label", "Filter");
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = iconSvg("filter");

  const badge = document.createElement("span");
  badge.className = "menu-filter-badge";
  badge.hidden = true;
  badge.setAttribute("aria-hidden", "true");

  row.append(button);
  circle.append(row);
  // The badge sits beside the lens, not in it, so the circle's edge can't clip
  // it; the wrapper carries the sizing and the badge straddles the rim.
  const wrap = document.createElement("div");
  wrap.className = "menu-filter-wrap";
  wrap.append(circle, badge);
  return { wrap, circle, button, badge };
}

// The filter pull-down: "In Library" (a toggle), "By Type" (opens a second
// panel layered over this one, growing out of the row), then a divider and a
// destructive "Clear all". The second panel has a header that repeats the By
// Type row, then the types: a short list plus "See more" (all 15). No "All
// types" row - none selected means all. Rows are built once; wireFilter
// decides which are shown.
function buildFilterPanel() {
  const panel = document.createElement("div");
  panel.id = "app-filter-panel";
  panel.className = "menu-panel menu-filter-panel";
  panel.setAttribute("role", "menu");
  panel.setAttribute("aria-label", "Filter");

  const list = document.createElement("div");
  list.className = "menu-panel-scroll overlay-scroll-host";

  const checkMark = () =>
    iconSvg("check").replace(
      'class="menu-icon',
      'class="menu-icon menu-check-mark',
    );

  const library = document.createElement("button");
  library.type = "button";
  library.className = "menu-panel-item menu-panel-check";
  library.setAttribute("role", "menuitemcheckbox");
  library.setAttribute("aria-checked", "false");
  library.innerHTML = `${iconSvg("library")}<span class="menu-panel-label">In Library<span class="menu-panel-count"></span></span>${checkMark()}`;

  const typesToggle = document.createElement("button");
  typesToggle.type = "button";
  typesToggle.className = "menu-panel-item menu-filter-types-toggle";
  typesToggle.setAttribute("role", "menuitem");
  typesToggle.setAttribute("aria-expanded", "false");
  typesToggle.setAttribute("aria-haspopup", "menu");
  typesToggle.setAttribute("aria-controls", "app-filter-sub");
  const typesRow = (extra = "") =>
    `${iconSvg("byType")}<span class="menu-panel-text"><span class="menu-panel-label">By Type</span><span class="menu-panel-sub">None applied</span></span>${iconSvg("chevron").replace('class="menu-icon', `class="menu-icon menu-chevron${extra}`)}`;
  typesToggle.innerHTML = typesRow();

  // The layered panel: its header sits exactly over the By Type row.
  const subPanel = document.createElement("div");
  subPanel.id = "app-filter-sub";
  subPanel.className = "menu-panel menu-filter-sub";
  subPanel.setAttribute("role", "menu");
  subPanel.setAttribute("aria-label", "By Type");
  const typesHeader = document.createElement("button");
  typesHeader.type = "button";
  typesHeader.className = "menu-panel-item menu-filter-types-toggle";
  typesHeader.setAttribute("role", "menuitem");
  typesHeader.setAttribute("aria-expanded", "true");
  typesHeader.innerHTML = typesRow(" menu-chevron-down");
  const subList = document.createElement("div");
  subList.className = "menu-panel-scroll overlay-scroll-host";
  const typesBox = document.createElement("div");
  typesBox.className = "menu-filter-types";
  subList.append(typesBox);
  subPanel.append(typesHeader, subList);
  const sub = [typesToggle, typesHeader].map((b) =>
    b.querySelector(".menu-panel-sub"),
  );

  list.append(library, typesToggle);

  const rows = new Map();
  for (const type of TYPES) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "menu-panel-item menu-filter-type";
    item.setAttribute("role", "menuitemcheckbox");
    item.setAttribute("aria-checked", "false");
    item.dataset.value = type.value;
    item.innerHTML = `${iconSvg("typeCheck")}<span class="menu-panel-label">${type.label}<span class="menu-panel-count"></span></span>`;
    rows.set(type.value, item);
  }

  const more = document.createElement("button");
  more.type = "button";
  more.className = "menu-panel-item menu-filter-type menu-filter-more";
  more.setAttribute("role", "menuitem");
  more.innerHTML = `<span class="menu-panel-label">See more</span>${iconSvg("chevron").replace('class="menu-icon', 'class="menu-icon menu-more-chevron')}`;

  const line = document.createElement("div");
  line.className = "menu-panel-separator";
  line.setAttribute("role", "separator");

  const clearAll = document.createElement("button");
  clearAll.type = "button";
  clearAll.className =
    "menu-panel-item menu-panel-item-destructive menu-filter-clear";
  clearAll.setAttribute("role", "menuitem");
  clearAll.disabled = true;
  clearAll.innerHTML = `${iconSvg("clearAll")}<span class="menu-panel-label">Clear all</span>`;

  panel.append(list, line, clearAll);
  return {
    panel,
    list,
    library,
    typesToggle,
    subPanel,
    subList,
    typesHeader,
    sub,
    typesBox,
    rows,
    more,
    clearAll,
  };
}

// Keeps the filter button, badge and panels in step with the filter state, and
// reports toggles back to it. Choosing a type keeps the panels open. Returns
// { prepare, onKey, owns, closeSub, cleanup }: call prepare() just before the
// panel opens; onKey/owns plug into wirePullDown.
function wireFilter({
  circle,
  button,
  badge,
  panel,
  list,
  library,
  typesToggle,
  subPanel,
  subList,
  typesHeader,
  sub,
  typesBox,
  rows,
  more,
  clearAll,
  filter,
  search,
}) {
  const reduced = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lerp = (a, b, t) => a + (b - a) * t;
  let isOpen = false;
  let full = false;
  // "See more" appends to the short list rather than reordering it, so the
  // rows already on screen stay put while the panel grows.
  const FULL_ORDER = [
    ...COMMON_TYPES,
    ...TYPES.map((t) => t.value).filter((v) => !COMMON_TYPES.includes(v)),
  ];

  // The type rows exist in the DOM only while the submenu is open, so
  // keyboard navigation never lands on a hidden row.
  function renderTypes() {
    const shown = isOpen
      ? full
        ? FULL_ORDER.map((v) => rows.get(v))
        : [...COMMON_TYPES.map((v) => rows.get(v)), more]
      : [];
    typesBox.replaceChildren(...shown);
  }

  // The submenu grows out of the By Type row. liquidGL forces transition: none
  // on lenses and follows a lens's size and position every frame, so the
  // spring drives plain CSS variables and an inline height. `v` is the open
  // amount (0 = the row, 1 = the full panel); `g` animates a height change
  // while it is open (See more). The header stays where the row was: the
  // panel's padding grows from 0 as it grows from the row's own rect.
  const PAD = 6;
  const MARGIN = 12;
  const MIN_TOP = 77;
  let row = { l: 0, t: 0, w: 0, h: 0 };
  let end = { x: 0, y0: 0, y1: 0, w: 0, h0: 0, h1: 0 };
  let v = 0;
  let g = 0;
  const paint = () => {
    const h = lerp(row.h, lerp(end.h0, end.h1, g), v);
    subPanel.style.setProperty("--sub-x", `${lerp(row.l, end.x, v)}px`);
    subPanel.style.setProperty(
      "--sub-y",
      `${lerp(row.t, lerp(end.y0, end.y1, g), v)}px`,
    );
    subPanel.style.setProperty("--sub-w", `${lerp(row.w, end.w, v)}px`);
    subPanel.style.setProperty("--sub-pad", `${PAD * v}px`);
    subPanel.style.setProperty("--sub-t", String(Math.min(v, 1)));
    subPanel.style.height = `${h}px`;
  };
  const rest = () => {
    // At rest the panel sizes itself; only its place stays fixed.
    subPanel.classList.remove("is-animating");
    for (const name of ["--sub-pad", "--sub-t"]) {
      subPanel.style.removeProperty(name);
    }
    subPanel.style.height = "";
    subPanel.style.setProperty("--sub-x", `${end.x}px`);
    subPanel.style.setProperty("--sub-y", `${end.y1}px`);
    subPanel.style.setProperty("--sub-w", `${end.w}px`);
  };
  const open = createSpring({
    onUpdate: (value) => {
      v = value;
      if (v > 0 || isOpen) paint();
    },
    onRest: (target) => {
      if (target === 1) return rest();
      subPanel.classList.remove("is-open", "is-animating");
      subPanel.style.height = "";
      typesBox.replaceChildren();
      v = 0;
    },
  });
  const grow = createSpring({
    onUpdate: (value) => {
      g = value;
      paint();
    },
    onRest: (target) => {
      if (target !== 1) return;
      end.h0 = end.h1;
      end.y0 = end.y1;
      g = 0;
      if (v >= 1) rest();
    },
  });

  // Where the panel would sit and how tall it would be at its natural size,
  // measured with the current rows. Starts level with the By Type row and
  // moves up only as far as needed to stay on screen.
  function measureEnd() {
    const rect = typesToggle.getBoundingClientRect();
    const room = window.innerHeight - MARGIN - MIN_TOP;
    subPanel.style.height = "";
    subPanel.style.removeProperty("--sub-w");
    subPanel.style.setProperty("--sub-pad", `${PAD}px`);
    subPanel.style.setProperty(
      "--sub-list-max",
      `${room - PAD * 2 - typesHeader.offsetHeight}px`,
    );
    const box = subPanel.getBoundingClientRect();
    const h = box.height;
    const w = Math.ceil(box.width);
    return {
      rect,
      h,
      w,
      x: Math.max(
        MARGIN,
        Math.min(rect.left - PAD, window.innerWidth - MARGIN - w),
      ),
      y: Math.max(
        MIN_TOP,
        Math.min(rect.top - PAD, window.innerHeight - MARGIN - h),
      ),
    };
  }

  function setSubOpen(next, { byKeyboard = false } = {}) {
    if (next === isOpen) return;
    isOpen = next;
    typesToggle.setAttribute("aria-expanded", String(next));
    if (next) {
      setCovered(true);
      full = false;
      grow.to(0, { instant: true });
      g = 0;
      renderTypes();
      subPanel.classList.add("is-open");
      const m = measureEnd();
      row = {
        l: m.rect.left,
        t: m.rect.top,
        w: m.rect.width,
        h: m.rect.height,
      };
      end = { x: m.x, y0: m.y, y1: m.y, w: m.w, h0: m.h, h1: m.h };
      if (reduced()) {
        open.to(1, { instant: true });
      } else {
        v = 0;
        subPanel.classList.add("is-animating");
        paint();
        open.to(1);
      }
      if (byKeyboard) {
        subPanel.querySelector('[role="menuitemcheckbox"]')?.focus();
      } else {
        typesHeader.focus({ preventScroll: true });
      }
      return;
    }
    // Collapse back into the row, wherever the spring currently is.
    setCovered(false);
    const rect = typesToggle.getBoundingClientRect();
    row = { l: rect.left, t: rect.top, w: rect.width, h: rect.height };
    end.h0 = end.h1;
    end.y0 = end.y1;
    grow.to(0, { instant: true });
    if (reduced()) {
      open.to(0, { instant: true });
    } else {
      subPanel.classList.add("is-animating");
      open.to(0);
    }
    typesToggle.focus({ preventScroll: true });
  }

  function seeMore() {
    const from = subPanel.getBoundingClientRect().height;
    full = true;
    grow.to(0, { instant: true });
    g = 0;
    renderTypes();
    // Focus moves to the first row the swap revealed.
    rows.get(FULL_ORDER[COMMON_TYPES.length]).focus({ preventScroll: true });
    const m = measureEnd();
    end = { ...end, y0: end.y1, y1: m.y, h0: from, h1: m.h };
    if (reduced() || m.h === from) {
      end.h0 = end.h1 = m.h;
      end.y0 = end.y1;
      v = 1;
      return rest();
    }
    subPanel.classList.add("is-animating");
    subPanel.style.height = `${from}px`;
    grow.to(1);
  }

  // Fix both panels' widths once: the parent to its own widest row, the
  // submenu to the widest of its header and the full type list, with room for
  // 3-digit counts, so nothing changes width as counts arrive or See more is
  // used.
  let widthFixed = false;
  function fixWidth() {
    if (widthFixed) return;
    widthFixed = true;
    const counts = [
      ...[...rows.values()].map((r) => r.querySelector(".menu-panel-count")),
      library.querySelector(".menu-panel-count"),
    ];
    counts.forEach((c) => (c.textContent = " (999)"));
    panel.classList.add("is-measuring");
    const parentW = Math.ceil(panel.getBoundingClientRect().width);
    panel.classList.remove("is-measuring");
    panel.style.setProperty("--filter-w", `${Math.max(220, parentW)}px`);

    isOpen = true;
    full = true;
    renderTypes();
    subPanel.classList.add("is-measuring");
    const subW = Math.ceil(subPanel.getBoundingClientRect().width);
    subPanel.classList.remove("is-measuring");
    subPanel.style.setProperty("--filter-w", `${Math.max(220, subW)}px`);
    isOpen = full = false;
    renderTypes();
    syncCounts();
  }

  function syncCounts() {
    const counts = filter.counts;
    panel.classList.toggle("has-counts", counts !== null);
    subPanel.classList.toggle("has-counts", counts !== null);
    const text = (n) => (counts === null ? "" : ` (${n ?? 0})`);
    for (const [value, item] of rows) {
      item.querySelector(".menu-panel-count").textContent = text(
        counts?.[value],
      );
    }
    library.querySelector(".menu-panel-count").textContent = text(
      counts?.inLibrary,
    );
  }

  function sync() {
    const total = filter.total;
    badge.hidden = total === 0;
    badge.textContent = String(total);
    button.setAttribute(
      "aria-label",
      total ? `Filter, ${total} selected` : "Filter",
    );
    button.title = button.getAttribute("aria-label");
    for (const [value, item] of rows) {
      item.setAttribute("aria-checked", String(filter.has(value)));
    }
    library.setAttribute("aria-checked", String(filter.inLibrary));
    for (const s of sub) {
      s.textContent = filter.count
        ? `${filter.count} Selected`
        : "None applied";
    }
    clearAll.disabled = total === 0;
  }

  // The dimmed parent can't be reached while the submenu is open (its own
  // click folds the submenu instead).
  const setCovered = (on) => {
    panel.classList.toggle("is-covered", on);
    list.inert = clearAll.inert = on;
  };

  const onList = (event) => {
    const item = event.target.closest("button");
    if (!item) return;
    if (item === typesToggle) {
      // Stop here so the panel's own click handler (which folds the submenu)
      // doesn't see the click that just opened it.
      event.stopPropagation();
      return setSubOpen(true, { byKeyboard: event.detail === 0 });
    }
    if (item === library) filter.toggleInLibrary();
  };
  const onSub = (event) => {
    const item = event.target.closest("button");
    if (!item) return;
    if (item === typesHeader) {
      return setSubOpen(false);
    }
    if (item === more) return seeMore();
    if (item.matches('[role="menuitemcheckbox"]')) {
      filter.toggle(Number(item.dataset.value));
    }
  };
  // Clicking the dimmed parent panel folds the submenu away.
  const onPanel = () => {
    if (isOpen) setSubOpen(false);
  };
  const onClearAll = (event) => {
    filter.clear();
    // A disabled button loses focus; keep keyboard users in the menu.
    if (event.detail === 0) library.focus();
  };
  const closeSub = () => {
    if (!isOpen && !subPanel.classList.contains("is-open")) return;
    isOpen = false;
    typesToggle.setAttribute("aria-expanded", "false");
    setCovered(false);
    open.to(0, { instant: true });
  };
  const closePanel = () => {
    closeSub();
    panel.classList.remove("is-open");
    button.setAttribute("aria-expanded", "false");
    if (circle.contains(document.activeElement)) document.activeElement.blur();
  };

  // Keys while the submenu is open belong to it: Escape and Left fold it,
  // Up/Down walk its rows.
  const onKey = (event) => {
    if (!isOpen) return false;
    if (event.key === "Escape" || event.key === "ArrowLeft") {
      event.preventDefault();
      setSubOpen(false);
      return true;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return false;
    const items = [...subPanel.querySelectorAll('[role^="menuitem"]')].filter(
      (e) => !e.disabled,
    );
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    const at = items.indexOf(document.activeElement);
    items[(at + step + items.length) % items.length].focus();
    return true;
  };

  list.addEventListener("click", onList);
  panel.addEventListener("click", onPanel);
  subPanel.addEventListener("click", onSub);
  const overlay = createOverlayScroll({
    scroller: subList,
    content: typesBox,
    host: subPanel,
    top: 6,
    bottom: 6,
  });
  clearAll.addEventListener("click", onClearAll);
  const offChange = filter.on("change", sync);
  const offCounts = filter.on("counts", syncCounts);
  const offExit = search.on("exit", closePanel);
  const offCover = search.on("cover", closePanel);
  sync();
  syncCounts();
  return {
    prepare() {
      closeSub();
      fixWidth();
    },
    onKey,
    owns: subPanel,
    closeSub,
    cleanup() {
      open.destroy();
      grow.destroy();
      overlay.destroy();
      list.removeEventListener("click", onList);
      panel.removeEventListener("click", onPanel);
      subPanel.removeEventListener("click", onSub);
      clearAll.removeEventListener("click", onClearAll);
      offChange();
      offCounts();
      offExit();
      offCover();
    },
  };
}

// The Library view's bottom bar: the lab's four sorts (the chosen one
// pressed) and Store, which opens a menu of stores upward. Labels are short
// to fit five across a phone; `title` is the full name.
const LIBRARY_SORTS = [
  { id: "recent", label: "Recent", title: "Recently played", icon: "sortRecent" },
  { id: "playtime", label: "Playtime", title: "Most played", icon: "sortPlaytime" },
  { id: "completion", label: "Completion", title: "Completion", icon: "sortCompletion" },
  { id: "name", label: "By Name", title: "By name", icon: "sortTitle" },
];

// Store names, in menu order (same names as the lab); others sort with Other.
const STORE_NAMES = {
  steam: "Steam",
  epic: "Epic",
  playstation: "PlayStation",
  xbox: "Xbox",
  microsoft: "Microsoft",
  ea: "EA",
  battlenet: "Battle.net",
  riot: "Riot",
  rockstar: "Rockstar",
  other: "Other",
  unknown: "Unknown",
};
const STORE_ORDER = Object.keys(STORE_NAMES);
const storeRank = (store) => {
  const at = STORE_ORDER.indexOf(store);
  return at < 0 ? STORE_ORDER.indexOf("other") : at;
};

// Builds and wires the Library bar and its Store menu. The bar shows while
// the Library view is up with nothing on top. The Store menu lists each store
// held with its game count, as checkboxes (none ticked means all), then Clear
// all; it closes when the bar shrinks or hides. Returns the elements, a
// setView(view) to call when the view changes, and cleanup.
function mountLibraryBar({ stage, shelf, library, search, game, view }) {
  const items = [
    ...LIBRARY_SORTS.map((sort) => ({
      ...sort,
      onSelect: () => shelf.setSort(sort.id),
    })),
    { id: "store", label: "Store", icon: "store" },
  ];
  const { bar, buttons } = buildBottomBar(items, iconSvg, {
    id: "app-library-bar",
    label: "Library",
  });
  const sortButtons = buttons.slice(0, LIBRARY_SORTS.length);
  sortButtons.forEach((button, i) => {
    button.title = LIBRARY_SORTS[i].title;
    button.setAttribute("aria-label", LIBRARY_SORTS[i].title);
  });
  const storeButton = buttons.at(-1);
  storeButton.title = "Store";
  storeButton.setAttribute("aria-haspopup", "menu");
  storeButton.setAttribute("aria-expanded", "false");
  storeButton.setAttribute("aria-controls", "app-store-panel");
  // Store is a menu, not a sort: set apart by a divider, and a count of the
  // stores chosen, shown only when some are.
  const divider = document.createElement("span");
  divider.className = "menu-bottom-divider";
  divider.setAttribute("aria-hidden", "true");
  storeButton.before(divider);
  const storeBadge = document.createElement("span");
  storeBadge.className = "menu-bottom-badge";
  storeBadge.hidden = true;
  storeBadge.setAttribute("aria-hidden", "true");
  storeButton.append(storeBadge);

  // Each button is as wide as its label needs (at least 54px), so short and
  // long labels sit evenly; measured once the labels have their font.
  const fitButtons = () => {
    const ctx = document.createElement("canvas").getContext("2d");
    for (const button of buttons) {
      const label = button.querySelector(".menu-bottom-label");
      const style = getComputedStyle(label);
      ctx.font =
        style.font ||
        `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const width = Math.ceil(ctx.measureText(label.textContent).width);
      button.style.setProperty("--bar-item", `${Math.max(54, width + 12)}px`);
    }
  };
  document.fonts?.ready.then(fitButtons);

  const panel = document.createElement("div");
  panel.id = "app-store-panel";
  panel.className = "menu-panel menu-store-panel has-counts";
  panel.setAttribute("role", "menu");
  panel.setAttribute("aria-label", "Store");
  const list = document.createElement("div");
  list.className = "menu-panel-scroll overlay-scroll-host";
  const line = document.createElement("div");
  line.className = "menu-panel-separator";
  line.setAttribute("role", "separator");
  const clearAll = document.createElement("button");
  clearAll.type = "button";
  clearAll.className = "menu-panel-item menu-panel-item-destructive";
  clearAll.setAttribute("role", "menuitem");
  clearAll.innerHTML = `${iconSvg("clearAll")}<span class="menu-panel-label">Clear all</span>`;
  panel.append(list, line, clearAll);

  function renderStores() {
    const counts = new Map();
    for (const g of library.games) {
      for (const store of g.stores ?? []) {
        counts.set(store, (counts.get(store) ?? 0) + 1);
      }
    }
    const stores = [...counts.keys()].sort(
      (a, b) => storeRank(a) - storeRank(b) || a.localeCompare(b),
    );
    list.replaceChildren(
      ...stores.map((store) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "menu-panel-item menu-filter-type";
        row.setAttribute("role", "menuitemcheckbox");
        row.dataset.store = store;
        row.innerHTML = `${iconSvg("typeCheck")}<span class="menu-panel-label">${STORE_NAMES[store] ?? store}<span class="menu-panel-count"> (${counts.get(store)})</span></span>`;
        return row;
      }),
    );
    sync();
  }

  function sync() {
    for (const [i, button] of sortButtons.entries()) {
      button.setAttribute(
        "aria-pressed",
        String(LIBRARY_SORTS[i].id === shelf.sort),
      );
    }
    for (const row of list.querySelectorAll("[data-store]")) {
      row.setAttribute("aria-checked", String(shelf.hasStore(row.dataset.store)));
    }
    clearAll.disabled = shelf.storeCount === 0;
    storeBadge.hidden = shelf.storeCount === 0;
    storeBadge.textContent = String(shelf.storeCount);
    const label = shelf.storeCount
      ? `Store, ${shelf.storeCount} selected`
      : "Store";
    storeButton.setAttribute("aria-label", label);
    storeButton.title = label;
  }

  const closeStore = () => {
    if (!panel.classList.contains("is-open")) return;
    panel.classList.remove("is-open");
    storeButton.setAttribute("aria-expanded", "false");
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  };

  const onList = (event) => {
    const row = event.target.closest("[data-store]");
    if (row) shelf.toggleStore(row.dataset.store);
  };
  const onClearAll = (event) => {
    shelf.clearStores();
    // A disabled button loses focus; keep keyboard users in the menu.
    if (event.detail === 0) list.querySelector("button")?.focus();
  };
  list.addEventListener("click", onList);
  clearAll.addEventListener("click", onClearAll);
  const offShelf = shelf.on("change", sync);
  sync();

  let current = view;
  const viewListeners = new Set();
  const isShown = () =>
    current === "library" && !search.active && !game.isOpen;
  const onChange = (fn) => {
    const run = () => {
      if (!isShown()) closeStore();
      fn();
    };
    viewListeners.add(run);
    const offs = [
      search.on("enter", run),
      search.on("exit", run),
      game.on("open", run),
      game.on("close", run),
    ];
    return () => {
      viewListeners.delete(run);
      offs.forEach((off) => off());
    };
  };

  const cleanups = [
    wirePullDown(panel, storeButton, {
      keepOpen: true,
      onOpen: () => {
        renderStores();
        // The menu's right edge lines up with the Store button's.
        stage.style.setProperty(
          "--store-right",
          `${stage.getBoundingClientRect().right - storeButton.getBoundingClientRect().right}px`,
        );
      },
    }),
    wireLibraryBar({
      bar,
      items,
      buttons,
      game,
      isShown,
      on: onChange,
      onCompact: closeStore,
    }),
    () => {
      list.removeEventListener("click", onList);
      clearAll.removeEventListener("click", onClearAll);
      offShelf();
    },
  ];

  return {
    bar,
    panel,
    fitButtons,
    setView(next) {
      current = next;
      viewListeners.forEach((fn) => fn());
    },
    cleanup: () => cleanups.forEach((fn) => fn()),
  };
}

// Slides the Back circle in and out with --back-t (0 hidden, 1 shown) on the
// stage, driven by the same kind of spring as the search pill. Clicking it
// closes the game page if one is open, otherwise leaves search mode. It shows
// whenever there is something to go back from.
function wireBack({ stage, circle, button, search, game }) {
  const reducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const spring = createSpring({
    onUpdate: (v) => stage.style.setProperty("--back-t", v.toFixed(4)),
    onRest: (target) => {
      if (target === 0) stage.classList.remove("is-back-active");
      // The view toggle is fully off-screen: drop its lens.
      else stage.classList.add("is-back-settled");
    },
  });

  function show(visible) {
    if (visible) stage.classList.add("is-back-active");
    else {
      stage.classList.remove("is-back-settled");
      if (circle.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
    spring.to(visible ? 1 : 0, { instant: reducedMotion() });
  }

  const onClick = (event) => {
    const source = event.detail === 0 ? "back-key" : "back";
    if (game.isOpen) game.close(source);
    else search.exit(source);
  };
  const offOpen = search.on("enter", () => show(true));
  const offClose = search.on("exit", () => show(false));
  const offGameOpen = game.on("open", () => show(true));
  const offGameClose = game.on("close", () => show(search.active));
  button.addEventListener("click", onClick);
  show(search.active || game.isOpen);

  return () => {
    spring.destroy();
    offOpen();
    offClose();
    offGameOpen();
    offGameClose();
    button.removeEventListener("click", onClick);
  };
}

// Opens and closes the search pill. The whole morph is one number, --search-t
// (0 = closed, 1 = open), set on the stage and driven by a spring; menu.css
// turns it into widths, so the look can change without touching this logic.
// The spring may overshoot 1 a little (that is the springy feel) but never
// goes below 0.
function wireSearch({
  stage,
  trigger,
  pill,
  input,
  clear,
  closePullDown,
  search,
  game,
}) {
  let target = 0;
  let restoreFocus = false;
  let openedByKeyboard = false;
  let enterByKeyboard = false;
  let resumeByKeyboard = false;

  const reducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Fully closed: tidy up the pill.
  function onRest(rested) {
    if (rested !== 0) return;
    stage.classList.remove("is-search-active");
    input.value = "";
    pill.classList.remove("has-text");
    if (restoreFocus) trigger.focus();
    restoreFocus = false;
  }

  const spring = createSpring({
    onUpdate: (v) => stage.style.setProperty("--search-t", v.toFixed(4)),
    onRest,
  });

  // Reverses from wherever it is, so rapid open/close never jumps or sticks.
  const run = () => spring.to(target, { instant: reducedMotion() });

  function open(byKeyboard) {
    if (target === 1) return;
    closePullDown();
    input.value = search.query;
    syncText();
    target = 1;
    restoreFocus = false;
    openedByKeyboard = byKeyboard;
    stage.classList.add("is-search-active");
    trigger.setAttribute("aria-expanded", "true");
    // A click or tap leaves the field unfocused (no phone keyboard popping up);
    // only the keyboard moves focus into it.
    if (byKeyboard) input.focus({ preventScroll: true });
    run();
  }

  // Focus only goes back to Search after Escape, and only if the pill was
  // opened from the keyboard: a mouse or touch user must never be left with a
  // focus ring on a pill button.
  function close(restore = false) {
    if (target === 0) return;
    target = 0;
    restoreFocus = restore && openedByKeyboard;
    trigger.setAttribute("aria-expanded", "false");
    run();
  }

  const syncText = () =>
    pill.classList.toggle("has-text", input.value.length > 0);

  // The field only reports what was typed (the state just records the query);
  // typing, clearing and clicking away never open or close anything.
  const onInput = () => {
    syncText();
    search.setQuery(input.value);
  };

  // Clicking Search starts search mode; this pill opens in response to the
  // state's "enter", like everything else that shows with it. With a game page
  // open it closes that first, which brings the covered search back.
  const onTrigger = (event) => {
    enterByKeyboard = event.detail === 0;
    if (game.isOpen) {
      resumeByKeyboard = enterByKeyboard;
      game.close("search");
    }
    search.enter();
  };
  // Escape closes the game page if one is open, otherwise leaves search mode,
  // from anywhere, even when focus is elsewhere. An open pull-down takes Escape
  // first (it marks it handled).
  const onKeydown = (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (game.isOpen) {
      event.preventDefault();
      game.close("escape");
      return;
    }
    if (!search.active) return;
    event.preventDefault();
    search.exit("escape");
  };
  // Pressing on the pill's glass or the clear button must not pull focus off
  // the field.
  const onPillMousedown = (event) => {
    if (event.target !== input) event.preventDefault();
  };
  const onClear = () => {
    input.value = "";
    syncText();
    search.setQuery("");
    input.focus({ preventScroll: true });
  };

  const offEnter = search.on("enter", () => open(enterByKeyboard));
  // The query set from outside (e.g. restored from the address) shows in the
  // field.
  const offQuery = search.on("query", (query) => {
    if (input.value === query) return;
    input.value = query;
    syncText();
  });
  // Back, Escape or browser back left search mode: discard the text, close.
  // Close first, then blur, so nothing reacts to the blur.
  // A game page covers search: the pill folds away but keeps the query, so
  // uncovering opens it again with the same text (focused only when Search was
  // pressed from the keyboard, so a phone keyboard never pops up on its own).
  const offCover = search.on("cover", () => {
    close(false);
    if (pill.contains(document.activeElement)) document.activeElement.blur();
  });
  const offUncover = search.on("uncover", () => {
    const byKeyboard = resumeByKeyboard;
    resumeByKeyboard = false;
    open(byKeyboard);
  });
  const offExit = search.on("exit", ({ source }) => {
    input.value = "";
    syncText();
    close(source === "escape" || source === "back-key");
    if (pill.contains(document.activeElement)) document.activeElement.blur();
  });

  trigger.addEventListener("click", onTrigger);
  input.addEventListener("input", onInput);
  clear.addEventListener("click", onClear);
  document.addEventListener("keydown", onKeydown);
  pill.addEventListener("mousedown", onPillMousedown);
  return () => {
    spring.destroy();
    offEnter();
    offQuery();
    offCover();
    offUncover();
    offExit();
    trigger.removeEventListener("click", onTrigger);
    input.removeEventListener("input", onInput);
    clear.removeEventListener("click", onClear);
    document.removeEventListener("keydown", onKeydown);
    pill.removeEventListener("mousedown", onPillMousedown);
  };
}

const ACTIONS = {
  // Same sign-out as the lab, then back to the sign-in screen at /.
  async signOut() {
    await signOut();
    location.replace("/");
  },
};

function buildPanelItem(item) {
  const el = document.createElement(item.action ? "button" : "a");
  el.className = "menu-panel-item";
  el.setAttribute("role", "menuitem");
  if (item.destructive) el.classList.add("menu-panel-item-destructive");
  if (item.action) {
    el.type = "button";
    let busy = false;
    el.addEventListener("click", async () => {
      if (busy) return;
      busy = true;
      el.disabled = true;
      try {
        await ACTIONS[item.action]();
      } catch (err) {
        console.warn(`Menu action "${item.action}" failed.`, err);
        busy = false;
        el.disabled = false;
      }
    });
  } else {
    el.href = item.href;
  }
  el.innerHTML = `${iconSvg(item.icon)}<span class="menu-panel-label">${item.label}</span>`;
  return el;
}
let glass = null;
let teardown = null;

// A pull-down: opens from `trigger`, closes on outside click, Escape (focus
// returns to the trigger, and the event is marked handled so search mode
// doesn't also leave) or choosing an entry - unless `keepOpen`, for menus of
// toggles. `onOpen` runs just before it shows. `onKey(event)` may consume a
// key first (a layered submenu); `owns` is an extra element that counts as
// inside for outside clicks; `onClose` runs whenever it closes.
function wirePullDown(
  panel,
  trigger,
  { keepOpen = false, onOpen, onClose, onKey, owns } = {},
) {
  const entries = () =>
    [...panel.querySelectorAll('[role^="menuitem"]')].filter(
      (e) => !e.disabled,
    );
  const isOpen = () => panel.classList.contains("is-open");

  function setOpen(open) {
    if (open) onOpen?.();
    else onClose?.();
    panel.classList.toggle("is-open", open);
    trigger.setAttribute("aria-expanded", String(open));
  }

  function onTrigger(event) {
    const opening = !isOpen();
    setOpen(opening);
    // Keyboard activation (detail 0) moves focus into the menu.
    if (opening && event.detail === 0) entries()[0]?.focus();
  }

  function onDocumentClick(event) {
    if (!isOpen()) return;
    // The click may have removed its own target (e.g. "See more" swaps the
    // list), so test the original path, not the live tree.
    const path = event.composedPath();
    if (owns && path.includes(owns)) return;
    if (path.includes(panel) || path.includes(trigger)) {
      // Choosing an entry closes the menu; the link still navigates.
      if (path.includes(panel) && !keepOpen) setOpen(false);
      return;
    }
    setOpen(false);
  }

  function onKeydown(event) {
    if (!isOpen()) return;
    if (onKey?.(event)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.focus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const list = entries();
    if (!list.length) return;
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    const at = list.indexOf(document.activeElement);
    list[(at + step + list.length) % list.length].focus();
  }

  trigger.addEventListener("click", onTrigger);
  document.addEventListener("click", onDocumentClick);
  document.addEventListener("keydown", onKeydown);
  return () => {
    trigger.removeEventListener("click", onTrigger);
    document.removeEventListener("click", onDocumentClick);
    document.removeEventListener("keydown", onKeydown);
  };
}

export async function mountMenu({
  search,
  filter,
  game,
  library,
  shelf,
  view,
  onView,
  onViewDrag,
}) {
  if (document.getElementById("app-menu-stage")) return;

  const nav = document.createElement("nav");
  nav.id = "app-menu";
  nav.className = "menu";
  nav.setAttribute("aria-label", "App menu");

  // The icon row: 44x44 buttons edge to edge.
  const row = document.createElement("div");
  row.className = "menu-row";
  row.append(...PILL_ITEMS.map(buildPillItem));
  nav.append(row);

  // Not inside the pill: liquidGL owns each lens's contents.
  const panel = document.createElement("div");
  panel.id = "app-menu-panel";
  panel.className = "menu-panel";
  panel.setAttribute("role", "menu");
  panel.setAttribute("aria-label", "More");
  for (const item of MENU_ITEMS) {
    if (item.separatorBefore) {
      const line = document.createElement("div");
      line.className = "menu-panel-separator";
      line.setAttribute("role", "separator");
      panel.append(line);
    }
    panel.append(buildPanelItem(item));
  }

  const stage = document.createElement("div");
  stage.id = "app-menu-stage";
  stage.className = "menu-stage";
  // The bar keeps the search pill and the main pill side by side, right-aligned.
  const bar = document.createElement("div");
  bar.className = "menu-bar";
  const {
    pill: searchPill,
    input: searchInput,
    clear: searchClear,
  } = buildSearchPill();
  const {
    wrap: filterWrap,
    circle: filterCircle,
    button: filterButton,
    badge: filterBadge,
  } = buildFilterButton();
  const {
    panel: filterPanel,
    subPanel: filterSub,
    ...filterParts
  } = buildFilterPanel();
  bar.append(filterWrap, searchPill, nav);
  const { circle: backCircle, button: backButton } = buildBackButton();
  const viewToggle = buildViewToggle(view);
  const { bar: bottomBar, buttons: bottomButtons } = buildBottomBar(
    BAR_ITEMS,
    iconSvg,
  );
  const libraryBar = mountLibraryBar({
    stage,
    shelf,
    library,
    search,
    game,
    view,
  });
  stage.append(
    viewToggle,
    backCircle,
    bar,
    bottomBar,
    libraryBar.bar,
    panel,
    filterPanel,
    filterSub,
    libraryBar.panel,
  );
  libraryBar.fitButtons();
  // The Customize drawer covers the page, so it is its own fixed box after
  // the stage (customize.css), with circles built like the Back circle.
  const customizeParts = buildCustomize(buildCircleButton, iconSvg);
  document.body.append(stage, customizeParts.layer);
  const customize = wireCustomize({ ...customizeParts, game });

  const trigger = row.querySelector('[data-opens="pull-down"]');
  const cleanups = [];
  if (trigger) cleanups.push(wirePullDown(panel, trigger));
  const filterWiring = wireFilter({
    circle: filterCircle,
    button: filterButton,
    badge: filterBadge,
    panel: filterPanel,
    subPanel: filterSub,
    ...filterParts,
    filter,
    search,
  });
  cleanups.push(
    wirePullDown(filterPanel, filterButton, {
      keepOpen: true,
      onKey: filterWiring.onKey,
      owns: filterSub,
      onClose: filterWiring.closeSub,
      onOpen: () => {
        filterWiring.prepare();
        // The panel lines up under the filter circle's left edge.
        stage.style.setProperty(
          "--filter-left",
          `${filterCircle.getBoundingClientRect().left}px`,
        );
      },
    }),
    filterWiring.cleanup,
  );
  cleanups.push(
    wireBack({ stage, circle: backCircle, button: backButton, search, game }),
    wireViewToggle(viewToggle, (next) => {
      onView?.(next);
      libraryBar.setView(next);
    }),
    libraryBar.cleanup,
    wireViewSwipe(viewToggle, { search, game, onDrag: onViewDrag }),
  );
  cleanups.push(
    wireBottomBar({
      bar: bottomBar,
      items: BAR_ITEMS,
      buttons: bottomButtons,
      game,
      context: { customize },
    }),
    customize.cleanup,
  );
  const searchTrigger = row.querySelector('[data-opens="search"]');
  if (searchTrigger) {
    cleanups.push(
      wireSearch({
        search,
        stage,
        trigger: searchTrigger,
        pill: searchPill,
        input: searchInput,
        clear: searchClear,
        game,
        closePullDown() {
          panel.classList.remove("is-open");
          trigger?.setAttribute("aria-expanded", "false");
        },
      }),
    );
  }
  teardown = () => cleanups.forEach((cleanup) => cleanup());

  try {
    const liquidGL = window.liquidGL ?? (await import(LIQUID_GL_URL)).default;
    if (HELPER) await loadScript(LIQUID_GL_HELPER_URL);
    // The menu may have been removed while the library was loading.
    if (!nav.isConnected) return;
    // Same shape as liquidGL's demos: one call per lens, content:false (the
    // children stay real DOM), zIndex so the search pill sits above the main
    // pill and the pull-down above both.
    glass = [
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-menu",
        content: false,
        zIndex: 1,
        helper: HELPER,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-back",
        content: false,
        zIndex: 1,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-views",
        content: false,
        zIndex: 1,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-bottom",
        content: false,
        zIndex: 1,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-library-bar",
        content: false,
        zIndex: 1,
      }),
      // The sync pill (sync-indicator.js), added to the stage just after
      // mountMenu; not there in pages without a library.
      document.getElementById("app-sync") &&
        liquidGL({
          ...GLASS_CONFIG,
          target: "#app-sync",
          content: false,
          zIndex: 1,
        }),
      liquidGL({
        ...GLASS_CONFIG,
        target:
          "#customize-back, #customize-relink, #customize-reset, #customize-save",
        content: false,
        zIndex: 1,
      }),
      // In the drawer's tab bar, its own fixed box above the drawer.
      liquidGL({
        ...GLASS_CONFIG,
        target: "#customize-tab-pill",
        content: false,
        zIndex: 1,
      }),
      // The full-screen image's Close: photographs only the viewer, so its
      // glass shows just the image (re-photographed as it zooms and moves).
      liquidGL({
        ...GLASS_CONFIG,
        snapshot: ".customize-viewer",
        target: "#customize-viewer-close",
        content: false,
        zIndex: 1,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-search",
        content: false,
        zIndex: 2,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-filter",
        content: false,
        zIndex: 2,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-menu-panel",
        content: false,
        zIndex: 3,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-filter-panel",
        content: false,
        zIndex: 3,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-store-panel",
        content: false,
        zIndex: 3,
      }),
      liquidGL({
        ...GLASS_CONFIG,
        target: "#app-filter-sub",
        content: false,
        zIndex: 4,
        // Small extra tint; the ::before layer does the blur and darkening.
        tint: "rgba(9, 9, 11, 0.15)",
      }),
    ]
      .flat()
      .filter(Boolean);
    for (const lens of glass) fitBevel(lens);
    trackGlassLenses(glass);
  } catch (err) {
    console.warn("Liquid glass unavailable, using a plain pill.", err);
  }
}

// Keeps a lens's rim the same width in pixels as on the reference card, and
// re-measures when the lens changes size (the pull-down has no size until it
// first opens). liquidGL reads lens.options every frame.
function fitBevel(lens) {
  if (!lens?.el || !lens.options) return;
  const fit = () => {
    const { width, height } = lens.el.getBoundingClientRect();
    const side = Math.min(width, height);
    if (side <= 0) return;
    lens.options.bevelWidth = Math.min(
      0.5,
      (GLASS_CONFIG.bevelWidth * BEVEL_REFERENCE_PX) / side,
    );
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(lens.el);
  lens._fitBevelObserver = observer;
}

export function unmountMenu() {
  teardown?.();
  teardown = null;
  for (const lens of [glass].flat()) {
    lens?._fitBevelObserver?.disconnect();
    lens?.destroy?.();
  }
  glass = null;
  document.getElementById("app-menu-stage")?.remove();
  document.getElementById("app-customize")?.remove();
}
