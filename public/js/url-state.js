// The address mirrors the search: /?q=zelda&types=0,1&library=1 (library=1 is
// In Library, and alone it is the library with nothing typed). The home
// screen's Library view is /?view=library, with &sort=name|playtime|completion
// when not sorted by most recent (replaced, never pushed, when either
// changes). A game page is
// its own page with its own address, /?game=1234 (pushed by app-shell.js);
// while it is open nothing here writes to the address. Written with
// replaceState while typing and filtering (it never adds history entries, and
// keeps the state object the history wiring relies on), read once on load so a
// refresh or a shared link comes back to the same search. No DOM.

const MAX_TYPE = 14;

// { query, types, library, game, view, sort } from a query string; types are
// integers 0-14, sorted; library is true for library=1; game is a positive
// integer or null; view is "library" or "home"; sort is the Library view's
// sort as written (checked by the caller), or null.
export function readUrl(search = location.search) {
  const params = new URLSearchParams(search);
  const query = (params.get("q") ?? "").trim();
  const types = [
    ...new Set(
      (params.get("types") ?? "")
        .split(",")
        .filter((part) => part !== "")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= MAX_TYPE),
    ),
  ].sort((a, b) => a - b);
  const rawGame = params.get("game") ?? "";
  const game = /^[1-9]\d{0,15}$/.test(rawGame) ? Number(rawGame) : null;
  return {
    query,
    types,
    library: params.get("library") === "1",
    game: Number.isSafeInteger(game) ? game : null,
    view: params.get("view") === "library" ? "library" : "home",
    sort: params.get("sort"),
  };
}

// The home screen's address for a view: /?view=library (plus &sort=name when
// the Library isn't on its default sort), or / for Home.
export function viewUrl(view, path = location.pathname, sort = null) {
  if (view !== "library") return path;
  return sort ? `${path}?view=library&sort=${sort}` : `${path}?view=library`;
}

export function buildUrl(
  query,
  types,
  path = location.pathname,
  game = null,
  library = false,
) {
  const params = new URLSearchParams();
  const q = String(query ?? "").trim();
  if (q) params.set("q", q);
  if (q || library) {
    if (types.length) params.set("types", types.join(","));
    if (library) params.set("library", "1");
  }
  if (game) params.set("game", String(game));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export function wireUrl({ searchState, filter, game }) {
  const write = () => {
    if (!searchState.active || game.isOpen) return;
    history.replaceState(
      history.state,
      "",
      buildUrl(
        searchState.query,
        filter.values,
        location.pathname,
        null,
        filter.inLibrary,
      ),
    );
  };
  const offs = [searchState.on("query", write), filter.on("change", write)];
  return () => offs.forEach((off) => off());
}
