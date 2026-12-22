// The results page: renders what a search session (search-session.js) exposes,
// and nothing else. No searching, no filtering decisions - those live in the
// session. It shows a card grid, skeletons while waiting, a short message for
// "no results" / an error, and reveals the pool 20 cards at a time as the
// trailing skeletons scroll into view.
//
// Cards are reconciled by game id, so a card (and its cover image) survives
// the head-start draw, the final draw, narrowing and paging without being
// rebuilt.

import { refreshGlass } from "/js/glass-refresh.js";
import { TYPES } from "/js/result-types.js";
import { releaseYear } from "/js/ranking.js";
import {
  displayImageUrl,
  loadImageForGlass,
  preloadImage,
} from "/js/image-url.js";

async function warmGameArt(id) {
  try {
    const { resolveGameArt } = await import("/js/game-art.js");
    const { banner, logo } = await resolveGameArt(id);
    preloadImage(banner, "banner");
    preloadImage(logo, "logo");
  } catch {
    // Only a head start; the game page does the real work.
  }
}

const PAGE_SIZE = 20;
const TRAILING = 12;
const TYPE_LABELS = new Map(TYPES.map((type) => [type.value, type.label]));

export const displayCoverUrl = (url) => displayImageUrl(url, "cover");

// Image loads can arrive in a burst; ask liquidGL to retake its snapshot once
// the burst settles rather than per image. A snapshot is expensive, so none is
// taken while the popular cards are sliding in (glassHoldUntil).
let glassTimer = null;
let glassHoldUntil = 0;
function refreshGlassSoon() {
  if (glassTimer) return;
  const wait = Math.max(120, glassHoldUntil - performance.now());
  glassTimer = setTimeout(() => {
    glassTimer = null;
    refreshGlass();
  }, wait);
}

// The popular cards' entrance (pages.css, placeholder-enter): each card starts
// ENTER_STAGGER_MS after the one before, up to ENTER_STAGGER_CARDS of them.
const ENTER_MS = 450;
const ENTER_STAGGER_MS = 35;
const ENTER_STAGGER_CARDS = 15;

// Puts a cover into a tile. liquidGL snapshots the page, so images ask for CORS
// (crossOrigin) and set src last; hosts that send no CORS headers fail that
// way, so one retry without it. Nothing usable leaves the plain dark tile.
function setCover(card, art, url) {
  const wanted = displayCoverUrl(url);
  const current = art.querySelector("img");
  if (current && current.dataset.src === wanted) return;
  current?.remove();
  card.classList.remove("is-cover-loading");
  card.classList.toggle("is-no-cover", !wanted);
  if (!wanted) return;

  const img = document.createElement("img");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.dataset.src = wanted;
  card.classList.add("is-cover-loading");

  loadImageForGlass(img, wanted, {
    onLoad() {
      card.classList.remove("is-cover-loading");
      refreshGlassSoon();
    },
    onError() {
      img.remove();
      card.classList.remove("is-cover-loading");
      card.classList.add("is-no-cover");
    },
  });
  // Already in memory (preloaded): no shimmer, not even for the frame before
  // the load event arrives.
  if (img.complete && img.naturalWidth > 0) {
    card.classList.remove("is-cover-loading");
  }
  art.append(img);
}

function cardText(game) {
  const type = TYPE_LABELS.get(game.game_type);
  const year = releaseYear(game);
  return {
    title: game.name ?? "",
    meta: [type, year].filter(Boolean).join(" · "),
  };
}

const CLOCK =
  '<path d="M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10s10-4.49 10-10S17.51 2 12 2m1 10c0 .36-.19.69-.5.87l-5.2 3l-1-1.73l4.7-2.71V6.01h2v6Z" />';
const TROPHY =
  '<path d="M7 21v-2h4v-3.1q-1.225-.275-2.187-1.037T7.4 12.95q-1.875-.225-3.137-1.637T3 8V7q0-.825.588-1.412T5 5h2V3h10v2h2q.825 0 1.413.588T21 7v1q0 1.9-1.263 3.313T16.6 12.95q-.45 1.15-1.412 1.913T13 15.9V19h4v2zm0-10.2V7H5v1q0 .95.55 1.713T7 10.8m10 0q.9-.325 1.45-1.088T19 8V7h-2z" />';

// Completion as a whole percentage, rounded down so only a full list says
// 100%; "–" when no store copy has a list.
function completionText(completion) {
  if (completion == null) return "–";
  return `${Math.floor(completion * 100)}%`;
}

// Playtime from seconds: "0h" when no store reports any, "38s", "37 min",
// then hours to one decimal ("14.6h", "34h").
function playtimeText(seconds) {
  if (!seconds) return "0h";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  const hours = Math.round(seconds / 360) / 10;
  return `${hours}h`;
}

// Last played: "Never", "Today", "Yesterday", "Nov 25" this year, else
// "Apr 27, 2022".
function lastPlayedText(iso, now = new Date()) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "Never";
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

// The library card's two lines in place of "type · year": clock playtime ·
// last played, then trophy earned/total · percentage (the trophy in platinum
// colour once a platinum is earned; a lone "–" with no list).
function setPlayLines(metaLine, game) {
  const time = playtimeText(game.playtime);
  const last = lastPlayedText(game.lastPlayed);
  const { trophies, platinum } = game;
  const won = trophies
    ? [`${trophies.earned}/${trophies.total}`, completionText(game.completion)]
    : ["–"];
  const key = `${time}|${last}|${won.join("|")}|${platinum}`;
  if (metaLine.dataset.play === key) return;
  metaLine.dataset.play = key;
  metaLine.classList.add("is-play");
  metaLine.innerHTML = "";
  for (const [icon, parts, extra] of [
    [CLOCK, [time, last], ""],
    [TROPHY, won, platinum ? " is-platinum" : ""],
  ]) {
    const line = document.createElement("span");
    line.className = `result-play${extra}`;
    line.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
    parts.forEach((text, i) => {
      if (i > 0) {
        const dot = document.createElement("span");
        dot.className = "result-play-dot";
        dot.textContent = "·";
        line.append(dot);
      }
      const label = document.createElement("span");
      label.className = "result-play-text";
      label.textContent = text;
      line.append(label);
    });
    if (extra) line.title = "Platinum earned";
    metaLine.append(line);
  }
}

// One card: a cover tile, then title, then "type · year", and an invisible
// button over the whole card that opens the game page (a real button, so Tab,
// Enter and Space work). The card carries its game id.
export function renderCard(game, owned = false, play = false) {
  const card = document.createElement("li");
  card.className = "result-card";
  card.dataset.id = String(game.id);

  const art = document.createElement("div");
  art.className = "result-cover";
  const name = document.createElement("p");
  name.className = "result-title";
  // The text sits in its own span so a long title can scroll (titleMarquee).
  name.append(document.createElement("span"));
  const meta = document.createElement("p");
  meta.className = "result-meta";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "result-open";
  card.append(art, name, meta, open);
  updateCard(card, game, owned, play);
  return card;
}

const OWNED_PILL = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.965 8.521Q20 8.26 20 8c0-2.379-2.143-4.288-4.521-3.965C14.786 2.802 13.466 2 12 2s-2.786.802-3.479 2.035C6.138 3.712 4 5.621 4 8q0 .26.035.521C2.802 9.215 2 10.535 2 12s.802 2.785 2.035 3.479A4 4 0 0 0 4 16c0 2.379 2.138 4.283 4.521 3.965C9.214 21.198 10.534 22 12 22s2.786-.802 3.479-2.035C17.857 20.283 20 18.379 20 16q0-.26-.035-.521C21.198 14.785 22 13.465 22 12s-.802-2.785-2.035-3.479m-9.01 7.895l-3.667-3.714l1.424-1.404l2.257 2.286l4.327-4.294l1.408 1.42z" /></svg>In Library`;

// The "In Library" pill, bottom left inside the cover, on games the owner has.
function setOwned(art, owned) {
  const pill = art.querySelector(".result-owned");
  if (owned && !pill) {
    const span = document.createElement("span");
    span.className = "result-owned";
    span.innerHTML = OWNED_PILL;
    art.prepend(span);
  } else if (!owned && pill) {
    pill.remove();
  }
}

function updateCard(card, game, owned, play = false) {
  const { title, meta } = cardText(game);
  const [art, name, metaLine, open] = card.children;
  const label = owned ? `${title}, in library` : title;
  if (open.getAttribute("aria-label") !== label) {
    open.setAttribute("aria-label", label);
  }
  const text = name.firstElementChild;
  if (text.textContent !== title) text.textContent = title;
  if (play) setPlayLines(metaLine, game);
  else if (metaLine.textContent !== meta) metaLine.textContent = meta;
  setCover(card, art, game.cover?.url);
  setOwned(art, owned);
}

// A skeleton card: same grid cell and shape as a real card, quiet shimmer.
export function renderSkeletonCard() {
  const card = document.createElement("li");
  card.className = "result-card is-skeleton";
  card.setAttribute("aria-hidden", "true");
  const art = document.createElement("div");
  art.className = "result-cover";
  const name = document.createElement("p");
  name.className = "result-title";
  const meta = document.createElement("p");
  meta.className = "result-meta";
  card.append(art, name, meta);
  return card;
}

// Makes the list hold exactly these games, in this order, followed by `pending`
// skeletons. Cards already there (matched by id) are moved, not rebuilt.
// `isOwned(id)` says which get the In Library pill; `play` swaps "type · year"
// for the playtime and last-played lines (the Library view).
export function syncCards(
  list,
  games,
  pending = 0,
  isOwned = () => false,
  play = false,
) {
  const existing = new Map();
  const skeletons = [];
  for (const node of [...list.children]) {
    if (node.dataset.id) existing.set(node.dataset.id, node);
    else skeletons.push(node);
  }

  let previous = null;
  let index = 0;
  for (const game of games) {
    const id = String(game.id);
    let node = existing.get(id);
    if (node) {
      existing.delete(id);
      updateCard(node, game, isOwned(game.id), play);
    } else {
      node = renderCard(game, isOwned(game.id), play);
    }
    // Position in the list, for the staggered entrance.
    const i = String(Math.min(index++, ENTER_STAGGER_CARDS));
    if (node.style.getPropertyValue("--i") !== i) node.style.setProperty("--i", i);
    const target = previous ? previous.nextSibling : list.firstChild;
    if (node !== target) list.insertBefore(node, target);
    previous = node;
  }
  for (const node of existing.values()) node.remove();

  // Skeletons already on screen stay as the same nodes so their shimmer never
  // restarts; only the difference is added or removed.
  for (const node of skeletons.splice(pending)) node.remove();
  for (const node of skeletons) {
    if (node.previousSibling !== previous)
      list.insertBefore(
        node,
        previous ? previous.nextSibling : list.firstChild,
      );
    previous = node;
  }
  for (let i = skeletons.length; i < pending; i++) {
    const node = renderSkeletonCard();
    list.append(node);
    syncShimmer(node);
  }
  list.toggleAttribute("aria-busy", pending > 0);
}

// Every shimmer shares one clock, so skeletons added later join in phase
// instead of starting their sweep from the beginning.
function syncShimmer(node) {
  if (typeof node.getAnimations !== "function") return;
  for (const animation of node.getAnimations({ subtree: true })) {
    animation.startTime = 0;
  }
}
// A cut-off title scrolls until its end shows, rests, dissolves back to the
// start, rests, and goes again. With a mouse it runs while the card is
// hovered, and leaving dissolves it back to where it started. On a touch
// screen (no hover) every cut-off title on screen runs by itself, after a
// short delay, and stops off screen. Every title moves at the same slow pace,
// easing in and out over the same ramps, so a longer one only takes longer.
// A cut-off title is marked .is-long whether or not it's moving (a soft fade
// at its right edge rather than an ellipsis), so starting and stopping change
// nothing but its position. Off under reduced motion.
const MARQUEE = {
  hoverDelayMs: 500,
  autoDelayMs: 1000, // on touch, before the first run
  pxPerSecond: 18,
  rampMs: 800, // easing up to that pace, and down from it
  minRampMs: 600,
  restMs: 1600, // at each end
  fadeMs: 400,
};
// Exact quadratic ease-in and ease-out, whose ends meet a constant pace.
const EASE_IN = "cubic-bezier(0.333, 0, 0.667, 0.333)";
const EASE_OUT = "cubic-bezier(0.333, 0.667, 0.667, 1)";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const noHover = matchMedia("(hover: none)");

// The scroll as [ms from its start, px moved, easing onward]. A quadratic
// ramp covers half the distance a full-pace stretch of the same time would.
function marqueeScroll(distance) {
  const full = MARQUEE.pxPerSecond / 1000;
  const rampMs = Math.max(MARQUEE.minRampMs, Math.min(MARQUEE.rampMs, distance / full));
  const pace = Math.min(full, distance / rampMs);
  const ramp = (pace * rampMs) / 2;
  const cruiseMs = (distance - 2 * ramp) / pace;
  return [
    [0, 0, EASE_IN],
    [rampMs, ramp, "linear"],
    [rampMs + cruiseMs, distance - ramp, EASE_OUT],
    [2 * rampMs + cruiseMs, distance, "linear"],
  ];
}

// .is-long adds MARQUEE_EDGE_PX of room after the text (so its end can rest
// clear of the fade); that room doesn't count when deciding if it fits.
const MARQUEE_EDGE_PX = 16;
function measureTitle(title) {
  if (!title.firstElementChild) return false;
  const room = title.classList.contains("is-long") ? MARQUEE_EDGE_PX : 0;
  const long = title.scrollWidth - room - title.clientWidth > 1;
  title.classList.toggle("is-long", long);
  return long;
}

function titleMarquee(list) {
  const running = new Map(); // title element -> { timer, animations }
  const fading = new Map(); // title element -> settles its fade-out now

  function run(title) {
    const state = running.get(title);
    const text = title.firstElementChild;
    if (!state || !text) return;
    const overflow = title.scrollWidth - title.clientWidth;
    const steps = marqueeScroll(overflow);
    const scroll = steps[steps.length - 1][0];
    const { restMs, fadeMs } = MARQUEE;
    const total = scroll + 2 * restMs + 2 * fadeMs;
    const at = (ms) => ms / total;
    const end = `translateX(${-overflow}px)`;
    const keyframes = [
      ...steps.map(([ms, px, easing]) => ({
        offset: at(ms),
        transform: `translateX(${-px}px)`,
        opacity: 1,
        easing,
      })),
      { offset: at(scroll + restMs), transform: end, opacity: 1 },
      { offset: at(scroll + restMs + fadeMs), transform: end, opacity: 0 },
      { offset: at(scroll + restMs + fadeMs), transform: "translateX(0)", opacity: 0 },
      { offset: at(scroll + restMs + 2 * fadeMs), transform: "translateX(0)", opacity: 1 },
      { offset: 1, transform: "translateX(0)", opacity: 1 },
    ];
    state.animations = [text.animate(keyframes, { duration: total, iterations: Infinity })];
  }

  function start(title, delay) {
    if (running.has(title)) return;
    fading.get(title)?.();
    if (!measureTitle(title)) return;
    const state = { animations: [] };
    state.timer = setTimeout(() => run(title), delay);
    running.set(title, state);
  }

  function reset(title, state) {
    clearTimeout(state.timer);
    for (const animation of state.animations) animation.cancel();
  }
  // Off screen or gone: no need to fade, just put it back.
  function drop(title) {
    const state = running.get(title);
    if (!state) return;
    running.delete(title);
    reset(title, state);
  }

  function stop(title) {
    const state = running.get(title);
    if (!state) return;
    running.delete(title);
    if (!state.animations.length) return reset(title, state);
    for (const animation of state.animations) animation.pause();
    const fadeOut = title.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: MARQUEE.fadeMs,
      fill: "forwards",
    });
    // Hovered again before the fade ends: start() settles it at once.
    const settle = () => {
      fading.delete(title);
      fadeOut.onfinish = null;
      reset(title, state);
      fadeOut.cancel();
    };
    fading.set(title, settle);
    fadeOut.onfinish = () => {
      settle();
      title.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MARQUEE.fadeMs });
    };
  }

  const titleOf = (event) =>
    event.target.matches?.(".result-card[data-id]")
      ? event.target.querySelector(".result-title")
      : null;
  const onEnter = (event) => {
    if (event.pointerType === "touch" || noHover.matches) return;
    if (reducedMotion.matches) return;
    const title = titleOf(event);
    if (title) start(title, MARQUEE.hoverDelayMs);
  };
  const onLeave = (event) => {
    if (noHover.matches) return;
    const title = titleOf(event);
    if (title) stop(title);
  };
  // Enter/leave don't bubble; a capturing listener still sees each card's.
  list.addEventListener("pointerenter", onEnter, true);
  list.addEventListener("pointerleave", onLeave, true);

  // Every title is measured whenever its size changes (a hidden page's titles
  // have none, and are measured once shown). Touch: a title runs while it's
  // on screen. A title whose text changes is measured and started afresh.
  const sized =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          for (const { target } of entries) measureTitle(target);
        });
  const auto = (title) =>
    noHover.matches && !reducedMotion.matches && title?.firstElementChild;
  const seen =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver((entries) => {
          for (const { target, isIntersecting } of entries) {
            if (isIntersecting && auto(target)) {
              start(target, MARQUEE.autoDelayMs);
            } else {
              drop(target);
            }
          }
        });
  const watch = (title) => {
    sized?.observe(title);
    seen?.observe(title);
  };
  const unwatch = (title) => {
    sized?.unobserve(title);
    seen?.unobserve(title);
  };
  const titlesIn = (node) =>
    node.nodeType === 1 && node.matches(".result-card[data-id]")
      ? [node.querySelector(".result-title")].filter(Boolean)
      : [];
  const changes = new MutationObserver((records) => {
    for (const { type, target, addedNodes, removedNodes } of records) {
      if (type === "childList" && target === list) {
        for (const node of removedNodes) {
          for (const title of titlesIn(node)) {
            unwatch(title);
            drop(title);
          }
        }
        for (const node of addedNodes) {
          for (const title of titlesIn(node)) watch(title);
        }
      } else {
        const title = target.closest?.(".result-title");
        if (!title) continue;
        drop(title);
        measureTitle(title);
        if (auto(title)) {
          seen?.unobserve(title);
          seen?.observe(title);
        }
      }
    }
  });
  changes.observe(list, { childList: true, subtree: true });
  for (const node of list.children) {
    for (const title of titlesIn(node)) watch(title);
  }

  return () => {
    list.removeEventListener("pointerenter", onEnter, true);
    list.removeEventListener("pointerleave", onLeave, true);
    changes.disconnect();
    sized?.disconnect();
    seen?.disconnect();
    for (const [title, state] of running) reset(title, state);
    for (const settle of [...fading.values()]) settle();
  };
}

// `session` is a search session (see search-session.js): { status, visible,
// generation, on("change") }. Nothing here knows how results are found.
// `play` shows playtime and last played under each card (the Library view).
export function createResultsPage(session, { onOpen, isOwned, play } = {}) {
  const element = document.createElement("section");
  element.className = "results";
  element.setAttribute("aria-label", "Results");

  const list = document.createElement("ul");
  list.className = "results-grid";
  const message = document.createElement("p");
  message.className = "results-message";
  message.hidden = true;
  const note = document.createElement("p");
  note.className = "results-note";
  note.hidden = true;
  note.textContent = "IGDB search failed";
  element.append(list, message, note);

  let revealed = PAGE_SIZE;
  let generation = session.generation;
  let observer = null;

  function observeTrailing() {
    const first = list.querySelector(".is-skeleton");
    if (!first || typeof IntersectionObserver === "undefined") return;
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        revealed += PAGE_SIZE;
        render();
      },
      { rootMargin: "0px 0px 100% 0px" },
    );
    observer.observe(first);
  }

  function showMessage(text) {
    message.textContent = text;
    message.hidden = false;
  }

  function render() {
    observer?.disconnect();
    observer = null;
    message.hidden = true;
    note.hidden = true;

    if (session.generation !== generation) {
      generation = session.generation;
      revealed = PAGE_SIZE;
      window.scrollTo(0, 0);
    }

    const { status } = session;
    const visible = session.visible;
    const shown = visible.slice(0, revealed);
    const entering =
      session.placeholder === true && !list.classList.contains("is-placeholder");
    list.classList.toggle("is-placeholder", session.placeholder === true);
    if (entering) {
      glassHoldUntil =
        performance.now() + ENTER_MS + ENTER_STAGGER_MS * ENTER_STAGGER_CARDS;
    }

    if (status === "blank") {
      syncCards(list, []);
    } else if (status === "loading") {
      syncCards(list, [], TRAILING);
    } else if (status === "error") {
      syncCards(list, []);
      showMessage("Couldn't search. Try again.");
    } else if (status === "partial") {
      // The real answer is still coming: the rest of the grid is skeletons.
      syncCards(list, shown, TRAILING, isOwned, play);
    } else if (!visible.length) {
      syncCards(list, []);
      showMessage("No results");
    } else {
      const remaining = visible.length - shown.length;
      syncCards(list, shown, Math.min(TRAILING, remaining), isOwned, play);
      observeTrailing();
      note.hidden = !session.failed;
    }
    if (performance.now() < glassHoldUntil) refreshGlassSoon();
    else refreshGlass();
  }

  const onClick = (event) => {
    const card = event.target.closest?.(".result-card[data-id]");
    if (card && event.target.closest(".result-open")) {
      onOpen?.(Number(card.dataset.id));
    }
  };
  list.addEventListener("click", onClick);

  // Pressing a card (mouse or pen) starts the game's art lookup and image
  // downloads before the click opens the page, which joins the same lookup.
  // Not on touch: there a press usually starts a scroll.
  const onPress = (event) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    const card = event.target.closest?.(".result-card[data-id]");
    if (card && event.target.closest(".result-open")) {
      warmGameArt(Number(card.dataset.id));
    }
  };
  list.addEventListener("pointerdown", onPress);
  const stopMarquee = titleMarquee(list);

  const off = session.on("change", render);
  render();

  return {
    element,
    destroy: () => {
      observer?.disconnect();
      stopMarquee();
      list.removeEventListener("click", onClick);
      list.removeEventListener("pointerdown", onPress);
      off();
    },
  };
}
