// Page switcher for the new app's content area. A "page" is just an element.
// Switching hides the page being left (it is not destroyed, so it keeps its
// state) and show()/back() bring pages back. Looks live in /css/pages.css.
//
// Covering: when something sits on top of the content (the game page sheet),
// setCovered(t) fades the content out as t goes 0 -> 1 and back in as it
// returns to 0, whatever page is showing. Every future page gets this for free.

export function createPageSwitcher(container) {
  const pages = new Map();
  const trail = [];
  let current = null;

  function register(name, element) {
    element.classList.add("page");
    element.dataset.page = name;
    element.hidden = true;
    pages.set(name, element);
    container.append(element);
  }

  // The slide between sibling pages in flight, if any: finish() ends it at once.
  let sliding = null;

  function display(name) {
    sliding?.finish();
    for (const [key, element] of pages) element.hidden = key !== name;
    current = name;
  }

  // Moving between sibling pages: the later-registered page sits to the
  // right, so Library comes in from the right and Home from the left. The page
  // being left is lifted out of the flow and held where it was on screen while
  // the new page shows from its top. drag(name) puts both in place and hands
  // back move(p) (p from 0, the old page, to 1, the new one, e.g. following a
  // finger) and release(keep), which runs the rest of the way to the new page
  // (keep) or back to the old one. A cancelled move puts the scroll back.
  const SLIDE_MS = 400;
  const SLIDE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

  function drag(name) {
    sliding?.finish();
    if (!pages.has(name) || !current || name === current) return null;
    const from = pages.get(current);
    const to = pages.get(name);
    const order = [...pages.keys()];
    const dir = order.indexOf(name) > order.indexOf(current) ? 1 : -1;
    const scroll = window.scrollY;
    const at = (p) => [
      `translateX(${dir * (1 - p) * 100}%)`,
      `translate(${-dir * p * 100}%, ${-scroll}px)`,
    ];
    const place = (p) => {
      [to.style.transform, from.style.transform] = at(p);
    };

    container.classList.add("is-sliding");
    from.classList.add("is-leaving");
    place(0);
    to.hidden = false;
    window.scrollTo(0, 0);

    let p = 0;
    let animations = [];
    let settled = false;
    const settle = (keep) => {
      if (settled) return;
      settled = true;
      sliding = null;
      for (const animation of animations) animation.cancel();
      to.style.transform = "";
      from.style.transform = "";
      (keep ? from : to).hidden = true;
      from.classList.remove("is-leaving");
      container.classList.remove("is-sliding");
      if (!keep) window.scrollTo(0, scroll);
    };
    sliding = { finish: () => settle(false) };

    return {
      move(next) {
        if (settled || animations.length) return;
        p = Math.min(Math.max(next, 0), 1);
        place(p);
      },
      release(keep) {
        if (settled || animations.length) return;
        if (keep) current = name;
        sliding = { finish: () => settle(keep) };
        const target = keep ? 1 : 0;
        const duration = Math.max(Math.abs(target - p) * SLIDE_MS, 150);
        const [toFrom, fromFrom] = at(p);
        const [toEnd, fromEnd] = at(target);
        animations = [
          to.animate([{ transform: toFrom }, { transform: toEnd }], {
            duration,
            easing: SLIDE_EASE,
            fill: "forwards",
          }),
          from.animate([{ transform: fromFrom }, { transform: fromEnd }], {
            duration,
            easing: SLIDE_EASE,
            fill: "forwards",
          }),
        ];
        animations[0].onfinish = () => settle(keep);
      },
    };
  }

  // Go to a page, remembering the one being left.
  function show(name) {
    if (!pages.has(name) || name === current) return;
    if (current) trail.push(current);
    display(name);
  }

  // Return to the page before the last show().
  function back() {
    const previous = trail.pop();
    if (previous) display(previous);
  }

  // Swap to a sibling page (Home and Library) without remembering the one
  // left, so back() from a page opened over it returns to the new one.
  // { animate: true } slides it in (not with reduced motion).
  function swap(name, { animate = false } = {}) {
    if (!pages.has(name) || name === current) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animate && current && !still) drag(name)?.release(true);
    else display(name);
  }

  // Set as the element's own opacity, not a custom property: those are
  // inherited, so changing one restyles everything in the content each frame.
  function setCovered(t) {
    const shown = 1 - Math.min(Math.max(t, 0), 1);
    container.style.opacity = shown >= 1 ? "" : shown.toFixed(4);
  }

  return {
    register,
    setCovered,
    drag,
    show,
    back,
    swap,
    get current() {
      return current;
    },
  };
}
