// The floating bottom toolbars: the game page's and the Library view's.
// Behaviour only - the look lives in css/menu.css (".menu-bottom"), and the
// glass lenses are made by menu.js, which owns GLASS_CONFIG. To add a game
// page button, add one entry to BAR_ITEMS.
//
// - The game page's shows only while the game page is open, rising and fading
//   in with the sheet (the game state's "progress" event, which follows the
//   sheet's spring and a finger's drag alike). The Library view's shows while
//   that view is up with nothing on top, and leaves as a game sheet rises.
// - Two looks, one number: --bar-t on the bar (not the stage, so each frame
//   restyles only the bar), 1 expanded (icon + label),
//   0 compact (smaller icons only), animated with a spring.
// - Scrolling the page either way makes it compact. Per Apple's HIG (tab bars,
//   minimise on scroll) it comes back when someone taps it or scrolls to the
//   top - scrolling up alone does not bring it back.
// - Tapping while compact only expands it; the item is not triggered.
// - Every time it rises it starts expanded.

import { createSpring } from "/js/spring.js";
import { refreshGlass } from "/js/glass-refresh.js";

// onSelect gets the context passed to wireBottomBar (menu.js) and the click.
export const BAR_ITEMS = [
  {
    id: "customize",
    label: "Customize",
    icon: "customize",
    // detail 0 = activated from the keyboard, not a pointer.
    onSelect: ({ customize }, event) =>
      customize.open({ byKeyboard: event.detail === 0 }),
  },
];

const EXPAND_ON_SCROLL_UP = false;
// Scrolled this far (px, either direction, cumulative) before it shrinks, so a
// twitch doesn't; and "at the top" tolerance.
const COMPACT_AFTER = 8;
const TOP_SLOP = 2;

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function buildBottomBar(
  items,
  iconSvg,
  { id = "app-bottom", label = "Game actions" } = {},
) {
  const bar = document.createElement("div");
  bar.id = id;
  bar.className = "menu menu-bottom";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", label);
  bar.style.setProperty("--bar-n", String(items.length));
  const row = document.createElement("div");
  row.className = "menu-row menu-bottom-row";
  const buttons = items.map((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "menu-item menu-bottom-item";
    button.dataset.item = item.id;
    button.setAttribute("aria-label", item.label);
    button.innerHTML = `${iconSvg(item.icon)}<span class="menu-bottom-label">${item.label}</span>`;
    return button;
  });
  row.append(...buttons);
  bar.append(row);
  return { bar, buttons };
}

// The movement every bottom toolbar shares: expanded/compact on scroll, tap
// to expand, and rising in or dropping out (--bar-show on the bar, its
// "is-active" class while any of it shows). `cap` limits how much of it may
// show (the game sheet's progress). `onCompact` runs when it shrinks.
function wireBarMotion({ bar, items, buttons, context, onCompact }) {
  let expanded = true;
  let moved = 0;
  let enter = 0;
  let cap = 1;

  const spring = createSpring({
    onUpdate: (v) => bar.style.setProperty("--bar-t", v.toFixed(4)),
  });
  spring.set(1);

  function setExpanded(next) {
    if (expanded === next) return;
    expanded = next;
    bar.classList.toggle("is-compact", !next);
    spring.to(next ? 1 : 0, { instant: reducedMotion() });
    if (!next) onCompact?.();
  }

  function render() {
    const show = Math.min(Math.max(Math.min(enter, cap), 0), 1);
    bar.style.setProperty("--bar-show", show.toFixed(4));
    bar.classList.toggle("is-active", show > 0.001);
  }
  const showSpring = createSpring({
    onUpdate: (v) => {
      enter = v;
      render();
    },
    onRest: (target) => {
      if (target === 1) refreshGlass();
    },
  });

  // Capture phase: while compact, a tap only expands, whatever it hit.
  function onClickCapture(event) {
    if (expanded) return;
    event.stopPropagation();
    event.preventDefault();
    moved = 0;
    setExpanded(true);
  }
  bar.addEventListener("click", onClickCapture, true);
  const onButtons = buttons.map((button, i) => {
    const fn = (event) => items[i].onSelect?.(context, event);
    button.addEventListener("click", fn);
    return fn;
  });

  return {
    scrolled(top, delta) {
      if (top <= TOP_SLOP) {
        moved = 0;
        setExpanded(true);
      } else {
        moved += Math.abs(delta);
        if (moved > COMPACT_AFTER) setExpanded(false);
      }
    },
    // Back to expanded, at once.
    reset() {
      moved = 0;
      expanded = true;
      bar.classList.remove("is-compact");
      spring.set(1);
    },
    // Rise in (true) or drop out (false) on the spring; `instant` jumps.
    show(on, { instant = false } = {}) {
      if (instant) showSpring.set(on ? 1 : 0);
      else showSpring.to(on ? 1 : 0, { instant: reducedMotion() });
      render();
    },
    setCap(value) {
      cap = value;
      render();
    },
    destroy() {
      bar.removeEventListener("click", onClickCapture, true);
      buttons.forEach((button, i) =>
        button.removeEventListener("click", onButtons[i]),
      );
      showSpring.destroy();
      spring.destroy();
    },
  };
}

// The game page's bar: it waits for the sheet to settle and for loading to
// end, then rises. It leaves with the sheet: the visible amount is never more
// than the sheet's progress.
export function wireBottomBar({ bar, items, buttons, game, context = {} }) {
  const motion = wireBarMotion({ bar, items, buttons, context });
  const SETTLED = 0.98;
  let loading = true;
  let sheet = 0;
  function sync() {
    if (!game.isOpen) return;
    motion.show(!loading && sheet >= SETTLED);
  }

  const offs = [
    game.on("scroll", ({ top, delta }) => motion.scrolled(top, delta)),
    game.on("progress", (v) => {
      sheet = v;
      motion.setCap(v);
      sync();
    }),
    game.on("loading", (on) => {
      loading = on;
      sync();
    }),
    game.on("open", () => {
      loading = true;
      motion.reset();
      motion.show(false, { instant: true });
    }),
    game.on("close", () => motion.show(false, { instant: true })),
  ];

  return () => {
    offs.forEach((off) => off());
    motion.destroy();
  };
}

// The Library view's bar: shown while `isShown()` (the Library view, with
// nothing on top), checked again whenever `on` reports a change; it leaves
// as the game sheet rises over it. Scrolling the window shrinks it.
export function wireLibraryBar({
  bar,
  items,
  buttons,
  game,
  isShown,
  on,
  context = {},
  onCompact,
}) {
  const motion = wireBarMotion({ bar, items, buttons, context, onCompact });
  let shown = false;
  function sync({ instant = false } = {}) {
    const next = isShown();
    if (next && !shown) motion.reset();
    shown = next;
    motion.show(next, { instant });
  }

  let lastY = window.scrollY;
  const onScroll = () => {
    const top = window.scrollY;
    const delta = top - lastY;
    lastY = top;
    if (shown) motion.scrolled(top, delta);
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  const offs = [
    on(() => sync()),
    game.on("progress", (v) => motion.setCap(1 - v)),
  ];
  sync({ instant: true });

  return () => {
    window.removeEventListener("scroll", onScroll);
    offs.forEach((off) => off());
    motion.destroy();
  };
}
