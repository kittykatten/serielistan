import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, deleteField,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { CONFIG } from "./config.js";

// ---------- Helpers ----------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const img = (p, size = "w342") => (p ? `https://image.tmdb.org/t/p/${size}${p}` : "");
const DAY = 86400000;
// Dates look the same as in the book app: "25 jan 2026", always with the year.
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const fmtDate = (d) => {
  if (!d) return "";
  const m = typeof d === "string" && /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (m) return `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}`;
  const dt = new Date(d);
  return isNaN(dt) ? "" : `${dt.getDate()} ${MON[dt.getMonth()]} ${dt.getFullYear()}`;
};

// Voting with thumbs: the value is the number of thumbs up (0 = thumbs down).
const THUMB = `<svg class="thumb" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21h4V9H2v12zM23 10c0-1.1-.9-2-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L14.2 1 7.6 7.6C7.2 7.9 7 8.4 7 9v10c0 1.1.9 2 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2z"/></svg>`;
const thumbs = (v) => (v === 0 ? `<span class="thumbs down">${THUMB}</span>` : `<span class="thumbs">${THUMB.repeat(v)}</span>`);
const INTEREST = [
  { v: 0, label: "No thanks" },
  { v: 1, label: "Maybe" },
  { v: 2, label: "Yes please" },
];
const OURS_MIN = 3; // total thumbs up needed for "Our shows"
const STATUS = { want: "Watchlist", watching: "Watching", done: "Finished", dropped: "Dropped" };

// Line icons (stroke, follow the text colour)
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.2"/><circle cx="16" cy="8" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="8" cy="16" r="1.2"/><circle cx="16" cy="16" r="1.2"/>',
  tv: '<rect x="2.5" y="7" width="19" height="13" rx="2"/><path d="M17 2.5 12 7 7 2.5"/>',
  film: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m3 7 2.5-4h15L18 7"/><path d="m9 3-2 4M14 3l-2 4"/>',
  list: '<path d="M18 21l-6-4-6 4V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5 3.5-5 3.5z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
  star: '<path d="M12 2.5l2.9 6.1 6.6.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.6-.7z"/>',
  shuffle: '<path d="M3 6h4l10 12h4M3 18h4l3-3.6M14 9.6 17 6h4M18 3l3 3-3 3M18 15l3 3-3 3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  clap: '<path d="M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m3 10 1.2-4.6a2 2 0 0 1 2.4-1.4l13 3.4-.6 2.6"/><path d="m8 4.6 2 3.6M13 5.9l2 3.6"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
};
const icon = (name, size = 20, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name] || ""}</svg>`;

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

// ---------- Config check ----------
const configured = !JSON.stringify(CONFIG).includes("KLISTRA-IN");
if (!configured) {
  $("#app").innerHTML = `
    <div class="center-page">
      <div class="logo">${icon("tv", 48)}</div>
      <h1>Almost there!</h1>
      <p>Open <b>config.js</b> and fill in your Firebase and TMDB keys.</p>
    </div>`;
  throw new Error("config.js is not filled in");
}

// Keep in step with VERSION in sw.js. Shown in the menu so you can check you have the latest.
const APP_VERSION = "v1.7.1 beta (v96)";

// Look for a new version on every start and when the app comes back to the foreground.
// When a new service worker takes over, reload once so the new files are used.
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    // Never reload in the middle of a movie import; reload when it has finished instead.
    const reloadWhenIdle = () => (typeof imp !== "undefined" && ["checking", "planned", "applying"].includes(imp.phase) ? setTimeout(reloadWhenIdle, 3000) : location.reload());
    reloadWhenIdle();
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") reg.update().catch(() => {});
    });
  }).catch(() => {});
}

// ---------- Firebase ----------
const fb = initializeApp(CONFIG.firebase);
const auth = getAuth(fb);
const db = initializeFirestore(fb, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// ---------- TMDB ----------
async function tmdbOnce(path, params) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  const key = CONFIG.tmdbApiKey;
  const headers = { accept: "application/json" };
  if (key.length > 60) headers.Authorization = `Bearer ${key}`; // v4-token
  else url.searchParams.set("api_key", key); // v3-nyckel
  url.searchParams.set("language", params.language || CONFIG.language);
  for (const [k, v] of Object.entries(params)) if (k !== "language") url.searchParams.set(k, v);
  const res = await fetch(url, { headers });
  if (!res.ok) { const err = new Error(`TMDB ${res.status}`); err.status = res.status; throw err; }
  return res.json();
}

// On TMDB server errors: retry, then fall back to English.
async function tmdb(path, params = {}) {
  try { return await tmdbOnce(path, params); }
  catch (err) {
    if (!(err.status >= 500) && err.status !== 429) throw err;
    await new Promise((r) => setTimeout(r, 700));
    try { return await tmdbOnce(path, params); }
    catch (err2) {
      if (params.language === "en-US") throw err2;
      return tmdbOnce(path, { ...params, language: "en-US" });
    }
  }
}

function providerList(...lists) {
  const seen = new Set();
  return lists.flat().filter(Boolean)
    .sort((a, b) => a.display_priority - b.display_priority)
    .filter((p) => !seen.has(p.provider_id) && seen.add(p.provider_id))
    .map((p) => ({ id: p.provider_id, name: p.provider_name, logo: p.logo_path }));
}

// Bump when fetchShowData stores new fields, so saved shows are fetched again.
const DATA_V = 3; // 3: series type (limited), keywords and language for moods
const needsRefresh = (s, maxAge) => Date.now() - (s.fetchedAt || 0) > maxAge || s.lang !== CONFIG.language || s.dataV !== DATA_V
  || (s.foreignKey || "") !== foreignKey();

// Services from other countries that someone has picked in Settings (e.g. Kanopy via a US library card).
// Stored per person as users/{uid}.foreign = [{ r: "US", id: 191, name: "Kanopy" }].
// Streaming services are one shared setting for both of you, in settings/shared.
// Until that exists (or while the database rules are not updated), everyone's own picks are combined.
function sharedSettings() {
  if (state.settings?.services || state.settings?.foreign) return { services: state.settings.services || [], foreign: state.settings.foreign || [] };
  const us = Object.values(state.users);
  const foreign = [];
  for (const f of us.flatMap((u) => u.foreign || [])) if (!foreign.some((g) => g.r === f.r && g.id === f.id)) foreign.push(f);
  return { services: [...new Set(us.flatMap((u) => u.services || []))], foreign };
}
const foreignServices = () => sharedSettings().foreign;
const foreignKey = () => [...new Set(foreignServices().map((f) => `${f.r}:${f.id}`))].sort().join(",");
// Picks out the chosen foreign services from TMDB's watch/providers results (all countries).
function foreignProviders(results, already) {
  const out = [];
  for (const f of foreignServices()) {
    const wp = results?.[f.r];
    if (!wp || already.some((p) => p.id === f.id) || out.some((p) => p.id === f.id)) continue;
    const hit = [...(wp.flatrate || []), ...(wp.free || []), ...(wp.ads || [])].find((p) => p.provider_id === f.id);
    if (hit) out.push({ id: f.id, name: `${hit.provider_name} (${f.r})`, logo: hit.logo_path || null, link: wp.link || null });
  }
  return out;
}
function streamList(d) {
  const wp = d["watch/providers"]?.results?.[CONFIG.region] || {};
  const local = providerList(wp.flatrate, wp.free, wp.ads).map((p) => ({ ...p, link: wp.link || null }));
  return [...local, ...foreignProviders(d["watch/providers"]?.results, local)];
}

// Runtime (minutes) per episode, fetched season by season (max 20 seasons per request).
async function fetchRuntimes(id, seasons) {
  const out = {};
  for (let i = 0; i < seasons.length; i += 20) {
    const chunk = seasons.slice(i, i + 20);
    const d = await tmdb(`/tv/${id}`, { append_to_response: chunk.map((x) => `season/${x.n}`).join(",") });
    for (const x of chunk) {
      const eps = d[`season/${x.n}`]?.episodes || [];
      const rt = Array(x.eps).fill(null);
      for (const e of eps) if (e.episode_number >= 1 && e.episode_number <= x.eps) rt[e.episode_number - 1] = e.runtime || null;
      out[x.n] = rt;
    }
  }
  return out;
}

async function fetchShowData(id) {
  const d = await tmdb(`/tv/${id}`, { append_to_response: "watch/providers,aggregate_credits,external_ids,videos,keywords" });
  let overview = d.overview;
  if (!overview) {
    try { overview = (await tmdb(`/tv/${id}`, { language: "en-US" })).overview; } catch {}
  }
  const wp = d["watch/providers"]?.results?.[CONFIG.region] || {};
  const ep = (x) => (x ? { s: x.season_number, e: x.episode_number, date: x.air_date || null } : null);
  const seasons = (d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0)
    .map((s) => ({ n: s.season_number, eps: s.episode_count }));
  try {
    const rts = await fetchRuntimes(d.id, seasons);
    for (const x of seasons) x.rt = rts[x.n] || [];
  } catch {}
  const vids = (d.videos?.results || []).filter((v) => v.site === "YouTube");
  const trailer = vids.find((v) => v.type === "Trailer" && v.official) || vids.find((v) => v.type === "Trailer") || vids.find((v) => v.type === "Teaser");
  return {
    tmdbId: d.id,
    name: d.name,
    originalName: d.original_name !== d.name ? d.original_name : null,
    poster: d.poster_path || null,
    backdrop: d.backdrop_path || null,
    overview: overview || "",
    year: (d.first_air_date || "").slice(0, 4),
    genres: (d.genres || []).map((g) => g.name),
    rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, voteCount: d.vote_count ?? null,
    tmdbStatus: d.status,
    ended: ["Ended", "Canceled"].includes(d.status),
    seasons,
    runtime: d.episode_run_time?.[0] || d.last_episode_to_air?.runtime || null,
    creators: (d.created_by || []).map((c) => c.name),
    tvType: d.type || null,
    keywords: (d.keywords?.results || []).map((k) => k.name).slice(0, 40),
    originalLanguage: d.original_language || null,
    networks: (d.networks || []).map((n) => n.name),
    cast: (d.aggregate_credits?.cast || []).slice(0, 15).map((c) => ({
      id: c.id, name: c.name, profile: c.profile_path || null,
      character: c.roles?.[0]?.character || "", episodes: c.total_episode_count || null,
    })),
    imdbId: d.external_ids?.imdb_id || null,
    trailer: trailer?.key || null,
    lastAired: ep(d.last_episode_to_air),
    nextAir: ep(d.next_episode_to_air),
    providers: {
      stream: streamList(d),
      rent: providerList(wp.rent, wp.buy),
      link: wp.link || null,
    },
    lang: CONFIG.language,
    foreignKey: foreignKey(),
    dataV: DATA_V,
    fetchedAt: Date.now(),
  };
}

// ---------- Episode logic ----------
const seasonsOf = (s) => s.seasons || [];
const isAired = (show, s, e) => !show.lastAired || s < show.lastAired.s || (s === show.lastAired.s && e <= show.lastAired.e);
const isWatched = (show, s, e) => {
  const p = show.progress;
  return !!p && (s < p.s || (s === p.s && e <= p.e));
};
function nextEp(show) {
  const ss = seasonsOf(show);
  if (!ss.length) return null;
  const p = show.progress || { s: 0, e: 0 };
  let cand = null;
  const cur = ss.find((x) => x.n === p.s);
  if (cur && p.e < cur.eps) cand = { s: p.s, e: p.e + 1 };
  else cand = ss.find((x) => x.n > p.s) ? { s: ss.find((x) => x.n > p.s).n, e: 1 } : null;
  return cand && isAired(show, cand.s, cand.e) ? cand : null;
}
function episodeCounts(show) {
  let total = 0, seen = 0;
  for (const s of seasonsOf(show)) for (let e = 1; e <= s.eps; e++) {
    if (!isAired(show, s.n, e)) continue;
    total++;
    if (isWatched(show, s.n, e)) seen++;
  }
  return { total, seen };
}
const epLabel = (x) => `S${x.s} · E${x.e}`;

// Total runtime in minutes, either for everything aired or only what is left to watch.
// Episodes without a runtime count as the show's average.
function runtimeMinutes(show, onlyUnwatched) {
  const known = seasonsOf(show).flatMap((s) => s.rt || []).filter(Boolean);
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : show.runtime;
  if (!avg) return null;
  let min = 0;
  for (const s of seasonsOf(show)) for (let e = 1; e <= s.eps; e++) {
    if (!isAired(show, s.n, e)) continue;
    if (onlyUnwatched && isWatched(show, s.n, e)) continue;
    min += s.rt?.[e - 1] || avg;
  }
  return Math.round(min);
}
function fmtDuration(min) {
  if (min == null) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}
// "20 episodes · 16 h 2 min" for everything aired so far.
function totalText(show) {
  const { total } = episodeCounts(show);
  if (!total) return "";
  const m = runtimeMinutes(show, false);
  return `${total} episode${total === 1 ? "" : "s"}${m ? ` · ${fmtDuration(m)}` : ""}`;
}

// "16 episodes · 58 min episodes · 15 h 25 min" on the series page
function lengthLine(show) {
  const { total } = episodeCounts(show);
  const m = runtimeMinutes(show, false), e = episodeMinutes(show);
  return [`${total} episode${total === 1 ? "" : "s"}`, e && `${e} min episodes`, m && fmtDuration(m)].filter(Boolean).join(" · ");
}

// "17 episodes · 13 h 30 min left" for aired episodes not yet watched.
function timeLeft(show) {
  const { total, seen } = episodeCounts(show);
  const left = total - seen;
  if (!left) return "";
  const m = runtimeMinutes(show, true);
  return `${left} episode${left === 1 ? "" : "s"}${m ? ` · ${fmtDuration(m)}` : ""} left`;
}

async function fetchMovieData(id) {
  const d = await tmdb(`/movie/${id}`, { append_to_response: "watch/providers,credits,videos,release_dates,keywords" });
  // The year a movie was first shown anywhere (festival premiere included), as Letterboxd and IMDb show it.
  // TMDB's own release date is often the later cinema release in the home country.
  const firstShown = (d.release_dates?.results || []).flatMap((c) => c.release_dates || []).map((r) => r.release_date).filter(Boolean).sort()[0];
  let overview = d.overview;
  if (!overview) {
    try { overview = (await tmdb(`/movie/${id}`, { language: "en-US" })).overview; } catch {}
  }
  const wp = d["watch/providers"]?.results?.[CONFIG.region] || {};
  const vids = (d.videos?.results || []).filter((v) => v.site === "YouTube");
  const trailer = vids.find((v) => v.type === "Trailer" && v.official) || vids.find((v) => v.type === "Trailer") || vids.find((v) => v.type === "Teaser");
  return {
    tmdbId: d.id,
    title: d.title || "",
    originalTitle: d.original_title && d.original_title !== d.title ? d.original_title : null,
    poster: d.poster_path || null,
    backdrop: d.backdrop_path || null,
    overview: overview || "",
    year: (firstShown || d.release_date || "").slice(0, 4),
    releaseDate: d.release_date || null,
    firstShown: firstShown ? firstShown.slice(0, 10) : null,
    runtime: d.runtime || null,
    genres: (d.genres || []).map((g) => g.name),
    rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, voteCount: d.vote_count ?? null,
    directors: (d.credits?.crew || []).filter((c) => c.job === "Director").map((c) => c.name),
    cast: (d.credits?.cast || []).slice(0, 12).map((c) => ({
      id: c.id, name: c.name, profile: c.profile_path || null, character: c.character || "",
    })),
    imdbId: d.imdb_id || null,
    keywords: (d.keywords?.keywords || []).map((k) => k.name).slice(0, 40),
    originalLanguage: d.original_language || null,
    country: (d.origin_country || [])[0] || d.production_countries?.[0]?.iso_3166_1 || null,
    trailer: trailer?.key || null,
    providers: {
      stream: streamList(d),
      rent: providerList(wp.rent, wp.buy),
      link: wp.link || null,
    },
    lang: CONFIG.language,
    foreignKey: foreignKey(),
    dataV: MOVIE_DATA_V,
    fetchedAt: Date.now(),
  };
}

// ---------- Series and movies: the same model ----------
// Every series and movie lives in "My stuff" (private: users/{uid}/shows and users/{uid}/movies)
// and/or "Our stuff" (shared: shows and sharedMovies), where you vote with thumbs.
const MOVIE_DATA_V = 2; // 2: year = first time shown anywhere
const K = {
  tv: {
    mine: (uid) => ["users", uid, "shows"], ours: ["shows"], fetch: (id) => fetchShowData(id), path: "tv",
    noun: "series", nouns: "series", emoji: icon("tv", 26), doneStatus: "done", maxAge: DAY,
    stale: (s, age) => needsRefresh(s, age),
  },
  movie: {
    mine: (uid) => ["users", uid, "movies"], ours: ["sharedMovies"], fetch: (id) => fetchMovieData(id), path: "movie",
    noun: "movie", nouns: "movies", emoji: icon("film", 26), doneStatus: "seen", maxAge: 30 * DAY,
    stale: (m, age) => Date.now() - (m.fetchedAt || 0) > age || m.lang !== CONFIG.language || m.dataV !== MOVIE_DATA_V
      || (m.foreignKey || "") !== foreignKey(),
  },
};
const KINDS = ["tv", "movie"];
const titleOf = (x) => x.name || x.title || "";
const languageName = (() => {
  let dn = null;
  try { dn = new Intl.DisplayNames(["en"], { type: "language" }); } catch {}
  return (code) => { try { return (dn && code && dn.of(code)) || code; } catch { return code; } };
})();
// The year to show: the one from your Letterboxd export if there is one, else the first time it was shown.
const yearShown = (x) => x.lbYear || x.year || "";
const PERSONAL_FIELDS = ["status", "addedAt", "seenAt", "myRating", "review", "lbYear", "suggested", "importKey", "tags", "where", "note", "progress", "updatedAt", "exported", "newOn", "plan", "planAt", "vinfo", "together"];
const SHARED_FIELDS = ["interest", "suggestedBy", "suggestedAt", "addedBy", "addedFor"];
// Only the TMDB data of an item, without anyone's personal or shared fields.
const baseData = (x) => Object.fromEntries(Object.entries(x).filter(([k]) => !PERSONAL_FIELDS.includes(k) && !SHARED_FIELDS.includes(k)));

// Moods are worked out from TMDB genres and keywords, the original language and your GFF labels.
// A movie or series can have several moods. Picking several moods narrows the choice: all must match.
const kwOf = (x) => new Set((x.keywords || []).map((k) => k.toLowerCase()));
const gOf = (x) => new Set(x.genres || []);
const any = (set, list) => list.some((v) => set.has(v));
// Whodunit: a mystery where someone finds out who did it (Knives Out, Agatha Christie). Never horror.
// A mystery with a murder or detective, but not horror, and not a romance that only has a murder in it (Where the Crawdads Sing)
const isWhodunit = (g, k) => g.has("Mystery") && !g.has("Horror") && !g.has("Romance") && any(k, ["murder mystery", "whodunit", "detective", "amateur detective"]);
const MOODS = {
  // Feelgood: a light genre is required; a drama also needs a light tone; dark themes rule it out
  feelgood: { label: "Feelgood", test: (x, g, k) => {
    const light = ["feel-good", "heartwarming", "witty", "lighthearted", "whimsical", "joyful", "playful", "comforting", "cheerful", "amused", "hilarious", "sweet", "charming", "wholesome", "funny"];
    const dark = ["tragic", "gore", "slasher", "grief", "harsh", "bleak", "disturbing", "shocking", "child abuse", "abuse", "rape", "sexual abuse", "suicide", "dying and death", "death of a child",
      "terminal illness", "cancer", "holocaust", "genocide", "war crimes", "torture", "addiction", "drug addiction", "depression", "domestic violence", "murder", "serial killer"];
    if (!any(g, ["Comedy", "Family", "Animation", "Romance", "Music", "Kids"])) return false;
    if (any(g, ["Horror", "War", "Thriller", "War & Politics"]) || any(k, dark)) return false;
    if (g.has("Drama") && !g.has("Comedy") && !g.has("Family") && !g.has("Animation") && !any(k, light)) return false;
    if (g.has("Documentary") && !any(k, light)) return false; // a music documentary is not feelgood by itself
    return true;
  } },
  artsy: { label: "Artsy fartsy", test: (x, g, k) =>
    (x.tags || []).some((t) => /^GFF/.test(t)) || (g.has("Drama") && ((x.originalLanguage && x.originalLanguage !== "en") || (x.voteCount != null && x.voteCount < 300))) },
  // Pew Pew: action, war and westerns. Thrillers are under Suspense.
  bang: { label: "Pew Pew", test: (x, g, k) =>
    any(g, ["Action", "War", "Western", "Action & Adventure", "War & Politics"]) || any(k, ["shootout", "heist", "gunfight", "martial arts", "car chase", "assassin", "explosion"]) },
  // Suspense: thrillers, and crime mysteries. Not horror, not action, not whodunits.
  suspense: { label: "Suspense", test: (x, g, k) =>
    (g.has("Thriller") || (g.has("Mystery") && g.has("Crime"))) && !any(g, ["Horror", "Action", "Action & Adventure"]) && !isWhodunit(g, k) },
  costume: { label: "Costume drama", test: (x, g, k) =>
    any(k, ["period drama", "costume drama", "16th century", "17th century", "18th century", "19th century", "victorian era", "georgian or regency era", "regency era", "edwardian era", "tudor", "historical drama"])
    || (g.has("History") && any(g, ["Drama", "Romance"])) },
  scary: { label: "Scary", test: (x, g, k) =>
    g.has("Horror") || any(k, ["supernatural", "haunted house", "ghost", "possession", "slasher", "creepy", "eerie", "menacing", "gore"]) },
  whodunit: { label: "Whodunit", test: (x, g, k) => isWhodunit(g, k) },
  forreal: { label: "For real", test: (x, g) => g.has("Documentary") },
  // Combine with For real for music documentaries
  music: { label: "Music", test: (x, g, k) =>
    g.has("Music") || any(k, ["musical", "music documentary", "musician", "rock 'n' roll", "concert", "concert film", "concert footage", "rock band",
      "singer", "alternative rock", "punk rock", "rock star", "music", "music history", "folk music", "jazz", "jazz singer or musician", "rock music",
      "country music", "jukebox musical", "hip-hop", "rapper", "band", "composer", "opera singer", "pop star", "music industry"]) },
  worlds: { label: "Other worlds", test: (x, g) => any(g, ["Science Fiction", "Fantasy", "Sci-Fi & Fantasy"]) },
};
const moodsOf = (x) => { const g = gOf(x), k = kwOf(x); return Object.keys(MOODS).filter((m) => MOODS[m].test(x, g, k)); };
// Series: a limited series tells one story in one season; finished means no more seasons are coming
// Language: Swedish and English are understood; everything else needs subtitles
const UNDERSTOOD = ["sv", "en"];
const LANGS = [["any", "Any language"], ["understood", "Swedish or English"], ["subtitled", "Subtitled"]];
const langOk = (x, v) => v === "any" || !v || (x.originalLanguage && (v === "understood") === UNDERSTOOD.includes(x.originalLanguage));
const isLimited = (x) => x.tvType === "Miniseries" || (x.tvType == null && x.ended && seasonsOf(x).length === 1);
const TIMES = {
  movie: [["any", "Any length"], ["90", "Under 90 min"], ["120", "Under 2 h"]],
  tv: [["any", "Any length"], ["30", "Episodes under 30 min"], ["45", "Under 45 min"], ["60", "Under 1 h"]],
};
const SORTS = [
  ["added", "Recently added"], ["addedOld", "Added longest ago"],
  ["short", "Shortest first"], ["long", "Longest first"],
  ["az", "A–Z"], ["za", "Z–A"],
  ["newest", "Newest"], ["oldest", "Oldest"],
  ["rating", "Best rated"], ["random", "Random order"],
];
// TMDB ratings from few votes are unreliable, so "Best rated" pulls them towards the middle
// until there are enough votes (the same idea as IMDb's top list).
const weighted = (x) => {
  if (!x.rating) return 0;
  if (x.voteCount == null) return x.rating; // not fetched yet
  const m = 150, c = 6.5;
  return (x.voteCount / (x.voteCount + m)) * x.rating + (m / (x.voteCount + m)) * c;
};
const fmtVotes = (n) => (n == null ? "" : n >= 1000 ? ` (${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k)` : ` (${n})`);
const ratingText = (x) => (x.rating ? `★ ${x.rating}${fmtVotes(x.voteCount)}` : "");
const shuffleKey = new Map(); // random order, mixed again each time you pick it
const yearNum = (x) => Number(yearShown(x)) || null;
const REMOVED_TAGS = ["Att se 2026"];
const SCOPE_LABEL = { mine: "My stuff", ours: "Our stuff" };

// ---------- State ----------
const savedMode = localStorage.getItem("mode");
const newFilters = () => ({ q: "", onServices: false, sort: "added", limit: 60, tag: null });
const newPick = (kind) => ({ open: false, time: "any", lang: "any", moods: [], decades: [], limited: false, finished: false, results: null, skipped: loadSkipped(kind) });
// Decades in Help me pick. Several can be picked: then one of them has to match.
const DECADES = [["pre80", "Pre-80s"], ["1980", "80s"], ["1990", "90s"], ["2000", "00s"], ["2010", "10s"], ["2020", "20s"]];
const decadeOf = (x) => { const y = yearNum(x); return !y ? null : y < 1980 ? "pre80" : String(Math.floor(y / 10) * 10); };
// "Not tonight" lasts until 05:00 the next morning, also if the app is closed (saved on this device)
const nextFive = () => { const d = new Date(); if (d.getHours() >= 5) d.setDate(d.getDate() + 1); d.setHours(5, 0, 0, 0); return d.getTime(); };
function loadSkipped(kind) {
  try {
    const v = JSON.parse(localStorage.getItem(`skipped-${kind}`) || "null");
    if (v && v.until > Date.now()) return new Set(v.ids);
  } catch {}
  return new Set();
}
function saveSkipped(kind, set) {
  try {
    if (set.size) localStorage.setItem(`skipped-${kind}`, JSON.stringify({ ids: [...set], until: nextFive() }));
    else localStorage.removeItem(`skipped-${kind}`);
  } catch {}
}
const state = {
  user: null,
  users: {}, // uid -> {name, wl, ...}
  settings: null, // shared settings (streaming services)
  settingsOk: false, // true when the shared settings can be read and written
  data: { tv: { mine: [], ours: [] }, movie: { mine: [], ours: [] } },
  loaded: { tv: { mine: false, ours: false }, movie: { mine: false, ours: false } },
  err: { tv: null, movie: null },
  mode: savedMode === "movies" || savedMode === "movie" ? "movie" : "tv",
  tab: { tv: localStorage.getItem("tab-tv") || "watchlist", movie: localStorage.getItem("tab-movie") || "watchlist" },
  scope: { tv: { watchlist: "mine", watched: "mine" }, movie: { watchlist: "mine", watched: "mine" } },
  filters: { tv: newFilters(), movie: newFilters() },
  ourFilter: { tv: "all", movie: "all" },
  pick: { tv: newPick("tv"), movie: newPick("movie") },
  search: { tv: { q: "", results: null, trending: null, loading: false }, movie: { q: "", results: null, trending: null, loading: false } },
  watchedLimit: 60,
  view: "home", // "home", "list" (a tab under Series or Movies), "pick" (Help me pick) or "search"
  pickKind: "movie",
  pickScope: "mine",
  gq: "", // the search box at the top
  gres: { movie: null, tv: null, loading: false },
  searchOpen: false, // phone: search row shown
  moreOpen: false, // phone: the More sheet
  starDialog: null, // { kind, id } when a fourth star is tried
  open: null, // { kind, id } for the detail sheet
  shorts: [], shortsLoaded: false, shortsErr: null,
  preview: null, // TMDB data for an item that is in neither list
  sheetSeason: null,
};
if (!["watchlist", "watching", "watched"].includes(state.tab.tv)) state.tab.tv = "watchlist";
if (state.tab.movie === "gff") state.tab.movie = "stats";
if (!["watchlist", "watched", "stats", "shorts", "plan"].includes(state.tab.movie)) state.tab.movie = "watchlist";

const list = (kind, scope) => state.data[kind][scope];
const get = (kind, scope, id) => list(kind, scope).find((x) => String(x.tmdbId) === String(id));
const ref = (kind, scope, id) => doc(db, ...(scope === "mine" ? K[kind].mine(state.user.uid) : K[kind].ours), String(id));
const members = () => Object.entries(state.users).map(([uid, u]) => ({ uid, name: u.name || "?" }))
  .sort((a, b) => (a.uid === state.user?.uid ? -1 : b.uid === state.user?.uid ? 1 : a.name.localeCompare(b.name)));
const myName = () => state.users[state.user?.uid]?.name;
const otherNames = () => members().filter((m) => m.uid !== state.user.uid).map((m) => m.name).join(" & ");
const isDone = (kind, x) => x.status === K[kind].doneStatus || x.status === "dropped";
// A series you watch together lives in Our stuff; your own copy then steps aside.
const oursActive = (kind, id) => { const o = get(kind, "ours", id); return !!o && o.status !== "want"; };
// Which copy the detail sheet works on (episodes, status)
function activeScope(kind, id) {
  if (oursActive(kind, id)) return "ours";
  if (get(kind, "mine", id)) return "mine";
  if (get(kind, "ours", id)) return "ours";
  return null;
}

// Compatibility with the movie import code
const myMovie = (id) => get("movie", "mine", id);
const myMovieRef = (id) => ref("movie", "mine", id);

// ---------- Votes ----------
const awaitsMyVote = (x) => x.interest?.[state.user.uid] === undefined;
// You have voted, but the other one has not answered yet (what you suggested and are waiting for)
const awaitsOthers = (x) => !awaitsMyVote(x) && members().some((m) => m.uid !== state.user.uid && x.interest?.[m.uid] === undefined);
const thumbsTotal = (x) => members().reduce((sum, m) => sum + (x.interest?.[m.uid] ?? 0), 0);
const isOurs = (x) => thumbsTotal(x) >= OURS_MIN;
const isMaybeLater = (x) => {
  const ms = members();
  return ms.length > 1 && !isOurs(x) && ms.every((m) => (x.interest?.[m.uid] ?? 0) >= 1);
};
const interestScore = (x) => members().reduce((sum, m) => sum + (x.interest?.[m.uid] ?? 1), 0);
// Up next: each person can star up to three things in Our stuff, only things they gave two thumbs
const MAX_STARS = 3;
const starCount = (x) => Object.values(x.stars || {}).filter(Boolean).length;
const myStars = (kind) => list(kind, "ours").filter((x) => x.status === "want" && x.stars?.[state.user.uid]);
const canStar = (x) => x.status === "want" && x.interest?.[state.user.uid] === 2;
const starBtn = (kind, x) => canStar(x)
  ? `<button class="starbtn ${x.stars?.[state.user.uid] ? "on" : ""}" data-action="star" data-kind="${kind}" data-id="${x.tmdbId}" aria-label="${x.stars?.[state.user.uid] ? "Remove from Up next" : "Put in Up next"}" title="Up next">${icon("star", 18)}</button>` : "";
const pendingVotes = (kind) => list(kind, "ours").filter((x) => x.status === "want" && awaitsMyVote(x));
function interestRow(x) {
  return `<div class="votes">${members().map((m) => {
    const v = x.interest?.[m.uid];
    return `<span class="vote ${v === undefined ? "pending" : ""}">${v === undefined ? "–" : thumbs(v)} ${esc(m.name)}</span>`;
  }).join("")}</div>`;
}

// ---------- Sign-in ----------
let unsubs = [];
onAuthStateChanged(auth, async (user) => {
  unsubs.forEach((u) => u()); unsubs = [];
  state.user = user;
  if (!user) return renderLogin();
  try {
    const me = await getDoc(doc(db, "users", user.uid));
    if (!me.exists() || !me.data().name) {
      const name = (user.displayName || user.email.split("@")[0]).split(" ")[0];
      await setDoc(doc(db, "users", user.uid), { name, email: user.email });
    }
  } catch (err) {
    return renderNoAccess(err);
  }
  startListening();
  festInit();
});

function renderLogin(error = "") {
  $("#app").innerHTML = `
    <div class="center-page">
      <div class="logo">${icon("tv", 48)}</div>
      <h1>What are we watching now?</h1>
      <p class="muted">Series and movies to watch</p>
      <button class="btn google" data-action="login">
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        Sign in with Google
      </button>
      ${error ? `<p class="error">${esc(error)}</p>` : ""}
    </div>`;
}

function renderNoAccess(err) {
  $("#app").innerHTML = `
    <div class="center-page">
      <div class="logo">${icon("lock", 48)}</div>
      <h1>No access</h1>
      <p><b>${esc(state.user?.email)}</b> is not on the list of allowed email addresses in the Firestore rules.</p>
      <p class="muted small">${esc(err?.code || err?.message || "")}</p>
      <button class="btn" data-action="logout">Sign out</button>
    </div>`;
}

// ---------- Realtime data ----------
let startedBackgroundWork = false;
function startListening() {
  if (unsubs.length) return;
  unsubs.push(onSnapshot(collection(db, "users"), (snap) => {
    state.users = {};
    snap.forEach((d) => (state.users[d.id] = d.data()));
    render();
    if (allLoaded()) scheduleOverlap();
  }, renderNoAccess));
  unsubs.push(onSnapshot(doc(db, "settings", "shared"), (snap) => {
    state.settingsOk = true;
    state.settings = snap.exists() ? snap.data() : null;
    render();
  }, () => { state.settingsOk = false; }));
  for (const kind of KINDS) {
    for (const scope of ["mine", "ours"]) {
      const path = scope === "mine" ? K[kind].mine(state.user.uid) : K[kind].ours;
      unsubs.push(onSnapshot(collection(db, ...path), (snap) => {
        state.data[kind][scope] = snap.docs.map((d) => d.data());
        state.loaded[kind][scope] = true;
        renderSoon();
        afterLoad();
      }, (err) => {
        state.err[kind] = err;
        state.loaded[kind][scope] = true;
        render();
      }));
    }
  }
  listenShorts();
  renderShell();
  importFromLink();
}
const allLoaded = () => KINDS.every((k) => state.loaded[k].mine && state.loaded[k].ours) && !KINDS.some((k) => state.err[k]);

// Runs after every data update: one-time clean-ups, then syncing of things watched together.
// ---------- Overlap: things the other person also has on their watchlist ----------
// Each person's app publishes coded ids (not titles) of what is on their own watchlist, in users/{uid}.wl.
// Another app can only ask "is this item on it?" for items it has itself; it cannot list yours.
const hashCache = new Map();
async function wlHash(uid, kind, id) {
  const key = `${uid}:${kind}:${id}`;
  if (hashCache.has(key)) return hashCache.get(key);
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const h = [...new Uint8Array(buf).slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("");
  hashCache.set(key, h);
  return h;
}
const alsoOn = new Map(); // "kind:id" -> names of others who have it on their watchlist
const othersWith = (kind, id) => alsoOn.get(`${kind}:${id}`) || [];
let overlapTimer = null;
function scheduleOverlap() { clearTimeout(overlapTimer); overlapTimer = setTimeout(updateOverlap, 1500); }
async function updateOverlap() {
  if (!crypto?.subtle || !state.user) return;
  const uid = state.user.uid;
  const mineWant = KINDS.flatMap((kind) => list(kind, "mine").filter((x) => x.status === "want" && myInterest(x) > 0).map((x) => [kind, x.tmdbId]));
  // Publish mine
  const my = (await Promise.all(mineWant.map(([k, id]) => wlHash(uid, k, id)))).sort();
  const cur = state.users[uid]?.wl || [];
  if (my.join() !== [...cur].sort().join()) updateDoc(doc(db, "users", uid), { wl: my }).catch(() => {});
  // Check the others' lists for what I have
  alsoOn.clear();
  for (const m of members().filter((mb) => mb.uid !== uid)) {
    const theirs = new Set(state.users[m.uid]?.wl || []);
    if (!theirs.size) continue;
    for (const [k, id] of mineWant) {
      if (theirs.has(await wlHash(m.uid, k, id))) alsoOn.set(`${k}:${id}`, [...(alsoOn.get(`${k}:${id}`) || []), m.name]);
    }
  }
  render();
}
// After adding something: does someone else have it too? Then offer to suggest it right away.
async function checkOverlapAfterAdd(kind, id, data) {
  const title = titleOf(data);
  if (!crypto?.subtle || get(kind, "ours", id)) return;
  for (const m of members().filter((mb) => mb.uid !== state.user.uid)) {
    const theirs = state.users[m.uid]?.wl || [];
    if (theirs.includes(await wlHash(m.uid, kind, id))) {
      if (confirm(`${m.name} also has ${title} on their watchlist. Suggest it to watch together?`)) await suggest(kind, id, data);
      return;
    }
  }
}

function afterLoad() {
  if (!allLoaded()) return;
  scheduleOverlap();
  if (!startedBackgroundWork) {
    startedBackgroundWork = true;
    migrate().then(() => inBackground(refreshStale)).then(() => inBackground(checkNewOnServices));
  }
  syncTogether();
}

// One-time moves when the app changes how data is stored.
const movingIds = new Set();
const KEEP_AS_MOVIES = [785338, 1041580, 723072, 1010857]; // Time to Pause, The Elephant Whisperers, Host, Leva tills jag dör
let movingAll = false;
// Runs when both your movies and your shorts have loaded
function moveShortMovies() {
  if (!state.shortsLoaded || state.shortsErr || !state.loaded.movie.mine) return;
  // Shorts that were among your movies: their rating and comment go to the short with the right title
  const TO_SHORTS = { 1012035: ["Jordbundna", 785591], 1449769: ["Nattpass", 926124] }; // Earthbound, Night Shift
  for (const [mid, [title, tid]] of Object.entries(TO_SHORTS)) {
    const m = get("movie", "mine", mid);
    if (!m || movingIds.has(mid)) continue;
    movingIds.add(mid);
    (async () => {
      const same = state.shorts.filter((x) => (x.title || "").toLowerCase() === title.toLowerCase()).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
      const day = lastView(m) || same[0]?.date || todayISO();
      const near = [...same].sort((a, b) => Math.abs(new Date(a.date) - new Date(day)) - Math.abs(new Date(b.date) - new Date(day)))[0];
      for (const x of same) if (!x.tmdbId) await updateDoc(shortsRef(x._id), { tmdbId: tid });
      const extra = { ...(m.myRating ? { rating: m.myRating } : {}), ...(m.review ? { comment: m.review } : {}) };
      if (near) { const fill = Object.fromEntries(Object.entries(extra).filter(([k]) => near[k] == null)); if (Object.keys(fill).length) await updateDoc(shortsRef(near._id), fill); }
      else await putShort({ title, date: day, runtime: m.runtime || null, country: "Sweden", where: m.where || null, note: m.note || null, tmdbId: tid, ...extra });
      await deleteDoc(ref("movie", "mine", mid));
    })().catch((err) => { movingIds.delete(mid); console.warn("Move to shorts failed", err); });
  }
  // Once: every seen movie under an hour moves to Shorts (you asked for it), except the ones you keep as movies
  const me = state.users[state.user.uid] || {};
  if (!me.shortsMoved && !movingAll) {
    movingAll = true;
    (async () => {
      const all = shortLookingMovies().filter((m) => !KEEP_AS_MOVIES.includes(Number(m.tmdbId)) && !TO_SHORTS[m.tmdbId]);
      for (const m of all) { await moveToShorts(m.tmdbId, false); await new Promise((r) => setTimeout(r, 300)); }
      await updateDoc(doc(db, "users", state.user.uid), { shortsMoved: true });
      if (all.length) toast(`${all.length} shorts moved from your movies to Shorts`);
    })().catch((err) => { movingAll = false; console.warn("Moving shorts failed", err); });
  }
}
async function migrate() {
  const uid = state.user.uid;
  const me = state.users[uid] || {};
  // v23: series not being watched together move from the shared list to your own list.
  if (!me.migratedSeries) {
    try {
      for (const s of list("tv", "ours").filter((x) => x.status !== "watching" && (x.addedBy || x.suggestedBy) === uid)) {
        const { interest, addedBy, suggestedBy, suggestedAt, addedFor, ...rest } = s;
        await setDoc(ref("tv", "mine", s.tmdbId), { ...rest, addedAt: s.addedAt || Date.now() });
        await deleteDoc(ref("tv", "ours", s.tmdbId));
      }
      await updateDoc(doc(db, "users", uid), { migratedSeries: true });
    } catch (err) { console.warn("Series move failed", err); }
  }
  // Places you renamed: "Nedladdad" is now "Plex"
  const PLACE_RENAMES = { Nedladdad: "Plex" };
  for (const m of list("movie", "mine").filter((x) => PLACE_RENAMES[x.where])) {
    updateDoc(ref("movie", "mine", m.tmdbId), { where: PLACE_RENAMES[m.where] }).catch(() => {});
  }
  // "Other" split up: movies noted Flygfilm or IPTV get that as their place (the note was only saying where).
  // Four without a note were also seen on a plane.
  const FLIGHT_IDS = [799766, 1022789, 585, 1241982]; // Better Man, Inside Out 2, Monsters, Inc., Moana 2
  for (const m of list("movie", "mine").filter((x) => x.where === "Other")) {
    const n = (m.note || "").trim();
    const place = /^flygfilm$/i.test(n) || FLIGHT_IDS.includes(Number(m.tmdbId)) ? "Flygfilm" : /^iptv$/i.test(n) ? "IPTV" : null;
    if (place) updateDoc(ref("movie", "mine", m.tmdbId), { where: place, ...(n ? { note: deleteField() } : {}) }).catch(() => {});
  }
  // Letterboxd reviews that start with the festival number ("GFF2026#2" and then the text):
  // the number belongs in Note. When Note already says something else, nothing is changed.
  for (const m of list("movie", "mine")) {
    const hit = /^\s*(GFF\s?\d{4}\s?#\s?\d+)\s*/i.exec(m.review || "");
    if (!hit) continue;
    const tag = hit[1].replace(/\s/g, "").toUpperCase(), note = (m.note || "").replace(/\s/g, "").toUpperCase();
    // When Note already has a festival number, Note is right (you confirmed Amrum and September Says)
    const rest = m.review.slice(hit[0].length).trim();
    updateDoc(ref("movie", "mine", m.tmdbId), { note: note ? m.note : tag, review: rest || deleteField() }).catch(() => {});
  }
  moveShortMovies();
  // Wrong matches you confirmed: sr (GFF 2024) is Lea Hartlaub's sr
  const MOVIE_FIXES = { 1013577: 1219595 };
  for (const [from, to] of Object.entries(MOVIE_FIXES)) {
    if (!get("movie", "mine", from) || movingIds.has(from)) continue;
    movingIds.add(from);
    replaceMovie(from, to, false).catch((err) => { movingIds.delete(from); console.warn("Fix failed", err); });
  }
  // Under an hour, but you keep them as movies
  for (const mid of KEEP_AS_MOVIES) {
    const m = get("movie", "mine", mid);
    if (m && !m.notShort) updateDoc(ref("movie", "mine", mid), { notShort: true }).catch(() => {});
  }
  // Series on TMDB, not movies: Dr. Horrible's Sing-Along Blog, and Faithless (Trolösa) which keeps its GFF label
  const SERIES_NOT_MOVIES = { 337374: 5739, 1369405: 261551 };
  for (const [mid, tvId] of Object.entries(SERIES_NOT_MOVIES)) {
    const m = get("movie", "mine", mid);
    if (!m || movingIds.has(mid)) continue;
    movingIds.add(mid);
    (async () => {
      if (!get("tv", "mine", tvId)) {
        const d = await K.tv.fetch(String(tvId));
        await setDoc(ref("tv", "mine", tvId), { ...baseData(d), status: "want", addedAt: m.addedAt || Date.now(), progress: { s: 0, e: 0 }, updatedAt: Date.now(), ...(m.tags ? { tags: m.tags } : {}) });
      }
      await deleteDoc(ref("movie", "mine", mid));
    })().catch((err) => console.warn("Move to series failed", err));
  }
  // Corrections you confirmed: viewing dates
  const VIEW_FIXES = { 680813: ["2021-02-06", "2022-02-06"] }; // Flee, seen twice
  for (const [fid, views] of Object.entries(VIEW_FIXES)) {
    const m = get("movie", "mine", fid);
    if (m && JSON.stringify(m.views || []) !== JSON.stringify(views)) {
      updateDoc(ref("movie", "mine", fid), { views, seenAt: new Date(views[views.length - 1] + "T12:00:00").getTime() }).catch(() => {});
    }
  }
  // Labels you no longer want, and festival labels shortened to "GFF 2022"
  const fixTag = (t) => t.replace(/^Göteborg Film Festival (\d+)/, "GFF $1");
  for (const kind of KINDS) {
    for (const m of list(kind, "mine").filter((x) => x.tags?.some((t) => REMOVED_TAGS.includes(t) || fixTag(t) !== t))) {
      updateDoc(ref(kind, "mine", m.tmdbId), { tags: [...new Set(m.tags.filter((t) => !REMOVED_TAGS.includes(t)).map(fixTag))] }).catch(() => {});
    }
  }
}

// When something is marked as watched together, it is added to each person's own Watched list once.
const syncing = new Set();
async function syncTogether() {
  const uid = state.user.uid;
  for (const kind of KINDS) {
    const done = K[kind].doneStatus;
    for (const o of list(kind, "ours").filter((x) => x.status === done && !x.addedFor?.[uid])) {
      const key = `${kind}:${o.tmdbId}`;
      if (syncing.has(key)) continue;
      syncing.add(key);
      try {
        const m = get(kind, "mine", o.tmdbId);
        const patch = kind === "movie" ? { status: "seen", seenAt: o.seenAt || Date.now() } : { status: "done", progress: o.progress || { s: 0, e: 0 }, updatedAt: Date.now() };
        if (m) { if (m.status !== done) await updateDoc(ref(kind, "mine", o.tmdbId), patch); }
        else await setDoc(ref(kind, "mine", o.tmdbId), { ...baseData(o), ...patch, addedAt: Date.now() });
        await updateDoc(ref(kind, "ours", o.tmdbId), { [`addedFor.${uid}`]: true });
      } catch (err) { console.warn("Sync failed", err); }
      syncing.delete(key);
    }
  }
}

// Fetch new episodes and streaming info for active items, a limited number per start.
async function refreshStale() {
  if (typeof imp !== "undefined" && imp.phase !== "idle" && imp.phase !== "applied") return;
  const jobs = [];
  for (const kind of KINDS) for (const scope of ["mine", "ours"]) {
    for (const x of list(kind, scope)) {
      const active = x.status === "want" || x.status === "watching";
      if (active && K[kind].stale(x, K[kind].maxAge)) jobs.push([kind, scope, x.tmdbId]);
    }
  }
  // A few per start keeps mobile data use low. Series you are watching come first.
  jobs.sort((a, b) => (a[0] === "tv" ? 0 : 1) - (b[0] === "tv" ? 0 : 1));
  // Seen movies from the import lack cast, trailer and links: fill in some each start, so search finds actors there too
  const fill = list("movie", "mine").filter((x) => x.status === "seen" && !x.cast).slice(0, 40).map((x) => ["movie", "mine", x.tmdbId]);
  jobs.splice(100, 0, ...fill);
  for (const [kind, scope, id] of jobs.slice(0, 100 + fill.length)) {
    try {
      const d = await K[kind].fetch(id);
      const x = get(kind, scope, id);
      const extra = scope === "mine" && x ? { provCheckedAt: Date.now(), ...arrivedPatch(x, d.providers?.stream || []) } : {};
      await updateDoc(ref(kind, scope, id), { ...d, ...extra });
    } catch {}
  }
}

// ---------- New on your services ----------
// Each time you open the app, a few watchlist items get their streaming info checked (small requests;
// fewer on mobile data). When something has arrived on one of your services, you are told.
function arrivedPatch(x, stream) {
  const svc = myServices();
  if (!svc || !x.provCheckedAt) return {}; // the first check only sets a starting point
  const before = new Set((x.providers?.stream || []).filter((p) => svc.has(p.id)).map((p) => p.id));
  const arrived = stream.filter((p) => svc.has(p.id) && !before.has(p.id));
  return arrived.length ? { newOn: { names: arrived.map((p) => p.name), at: Date.now() } } : {};
}
async function checkNewOnServices() {
  if (!myServices()) return;
  const n = 200;
  const todo = KINDS.flatMap((kind) => list(kind, "mine").filter((x) => x.status === "want" && Date.now() - (x.provCheckedAt || 0) > 3 * DAY).map((x) => [kind, x]))
    .sort((a, b) => (a[1].provCheckedAt || 0) - (b[1].provCheckedAt || 0)).slice(0, n);
  for (const [kind, x] of todo) {
    try {
      const d = await tmdb(`/${K[kind].path}/${x.tmdbId}/watch/providers`);
      const stream = streamList({ "watch/providers": d });
      await updateDoc(ref(kind, "mine", x.tmdbId), { "providers.stream": stream, provCheckedAt: Date.now(), ...arrivedPatch(x, stream) });
    } catch {}
  }
  const news = newOnServices();
  if (news.length) toast(`${news.length} ${news.length === 1 ? "thing" : "things"} from your watchlist ${news.length === 1 ? "is" : "are"} now on your services`);
}
// Only things you gave two thumbs (Yes please). Maybe and No thanks are not worth an alert.
// Shown for 7 days, until you open it, or until you tap Dismiss
const newOnServices = () => KINDS.flatMap((kind) => list(kind, "mine").filter((x) => x.status === "want" && x.newOn && myInterest(x) === 2 && Date.now() - (x.newOn.at || 0) < 7 * DAY).map((x) => [kind, x]));
function newsBanner(kind) {
  const news = newOnServices().filter(([k]) => k === kind);
  if (!news.length) return "";
  return `<section class="news card">
    <h3>New on your services <button class="btn link small" data-action="dismissNews" data-kind="${kind}">Dismiss</button></h3>
    <ul>${news.map(([k, x]) => `<li data-action="open" data-kind="${k}" data-id="${x.tmdbId}"><b>${esc(titleOf(x))}</b> <span class="muted">on ${esc(x.newOn.names.join(", "))}</span></li>`).join("")}</ul>
  </section>`;
}

// ---------- Changing things ----------
function save(kind, scope, id, patch) {
  if (kind === "tv") patch = { ...patch, updatedAt: Date.now() };
  return updateDoc(ref(kind, scope, id), patch).catch((err) => toast("Could not save: " + err.message));
}

async function addMine(kind, id, data) {
  if (get(kind, "mine", id)) return toast("Already in your watchlist");
  try {
    data = data || (await K[kind].fetch(id));
    const extra = kind === "tv" ? { progress: { s: 0, e: 0 }, updatedAt: Date.now() } : {};
    await setDoc(ref(kind, "mine", id), { ...baseData(data), status: "want", addedAt: Date.now(), ...extra });
    toast(`${titleOf(data)} added to your watchlist`);
    checkOverlapAfterAdd(kind, id, data);
  } catch (err) { toast("Could not add: " + err.message); }
}

async function suggest(kind, id, data = null) {
  const uid = state.user.uid;
  const base = get(kind, "mine", id) || data || (String(state.preview?.tmdbId) === String(id) ? state.preview : null);
  if (!base) return;
  try {
    if (!get(kind, "mine", id) && !data) await addMine(kind, id, base);
    const extra = kind === "tv" ? { progress: { s: 0, e: 0 }, updatedAt: Date.now() } : {};
    await setDoc(ref(kind, "ours", id), {
      ...baseData(base), status: "want", interest: { [uid]: 2 }, suggestedBy: uid, suggestedAt: Date.now(), addedAt: Date.now(), ...extra,
    });
    toast(`Suggested to ${otherNames() || "watch together"}`);
  } catch (err) { toast("Could not share: " + err.message); }
}

// Watching is sorted by the last episode marked (by either of you, for series you watch together).
// Changing thumbs, stars or labels does not move a series. Older series without it use the last change.
const lastWatched = (x) => x.lastEpAt || x.updatedAt || 0;
// NEW: a series the other one put straight into watching together. Gone when you open it,
// mark an episode, or after 7 days.
const isNew = (x) => { const t = x.newFor?.[state.user.uid]; return !!t && Date.now() - t < 7 * DAY; };
const clearNew = (scope, x) => (scope === "ours" && x?.newFor?.[state.user.uid] ? { [`newFor.${state.user.uid}`]: deleteField() } : {});

// Watching, but every aired episode is watched: shown under Watched until new episodes air.
const caughtUp = (show) => show.status === "watching" && seasonsOf(show).length > 0 && !nextEp(show);

function advance(kind, scope, id) {
  const show = get(kind, scope, id);
  const n = show && nextEp(show);
  if (!n) return;
  const patch = { progress: { s: n.s, e: n.e }, lastEpAt: Date.now(), ...clearNew(scope, show) };
  if (show.status !== "watching") patch.status = "watching";
  if (scope === "ours" && show.status === "want") patch.stars = deleteField(); // started watching: stars are freed
  const after = nextEp({ ...show, progress: n });
  if (!after && show.ended) { patch.status = "done"; toast(`You finished ${show.name}!`); }
  else if (!after) toast(`✓ Caught up – moved to Watched until new episodes air`);
  else toast(`✓ ${epLabel(n)} watched`);
  save(kind, scope, id, patch);
}

// ---------- Main view ----------
// Navigation: a side menu on wide screens, a bar at the bottom on phones. Same items, same icons.
const TABS = {
  tv: [["watchlist", "list", "Watchlist"], ["watching", "play", "Watching"], ["watched", "check", "Watched"]],
  movie: [["watchlist", "list", "Watchlist"], ["watched", "check", "Watched"], ["stats", "chart", "Statistics"], ["shorts", "clap", "Shorts"], ["plan", "calendar", "Plan"]],
};
const TAB_NAMES = { watchlist: "Watchlist", watching: "Watching", watched: "Watched", stats: "Statistics", shorts: "Shorts", plan: "Plan" };
const KIND_NAMES = { tv: "Series", movie: "Movies" };
function renderShell() {
  $("#app").innerHTML = `
    <div class="layout">
      <aside class="side" id="side"></aside>
      <div class="content">
        <header class="top">
          <div class="top-row">
            <h1 class="ptitle" id="ptitle"></h1>
            <label class="gsearch" id="gsearchWrap">${icon("search", 18)}
              <input id="gsearch" type="search" placeholder="Search series and movies: title, director, actor, label…" autocomplete="off">
            </label>
            <button class="iconbtn phone-only" data-action="searchToggle" aria-label="Search">${icon("search", 22)}</button>
            <button class="avatar" data-action="menu" aria-label="Settings">${esc((myName() || "?").slice(0, 1).toUpperCase())}</button>
          </div>
          <div class="modes phone-only" id="modeSeg"></div>
        </header>
        <main id="main"></main>
      </div>
      <nav class="tabs phone-only" id="tabbar"></nav>
      <div id="moreSheet"></div>
      <div id="dialog"></div>
    </div>`;
  const input = $("#gsearch");
  input.value = state.gq;
  input.oninput = (e) => onGlobalSearch(e.target.value);
  render();
}

function navHtml() {
  const item = (kind, tab, ic, label) => {
    const on = state.view === "list" && state.mode === kind && state.tab[kind] === tab;
    const n = tab === "watchlist" ? pendingVotes(kind).length : 0;
    return `<button class="nav ${on ? "on" : ""}" data-action="nav" data-kind="${kind}" data-tab="${tab}">${icon(ic)}<span>${label}</span>${n ? `<span class="nbadge">${n}</span>` : ""}</button>`;
  };
  return `
    <button class="brand" data-action="navHome" aria-label="Home"><div class="brand-logo">${icon("tv", 20)}</div><span>What are we<br>watching now?</span></button>
    <button class="nav ${state.view === "home" ? "on" : ""}" data-action="navHome">${icon("home")}<span>Home</span></button>
    <button class="nav ${state.view === "pick" ? "on" : ""}" data-action="navPick">${icon("dice")}<span>Help me pick</span></button>
    ${KINDS.map((kind) => `<div class="grp">${icon(kind === "tv" ? "tv" : "film", 14)}${KIND_NAMES[kind]}</div>
      ${TABS[kind].map(([tab, ic, label]) => item(kind, tab, ic, label)).join("")}`).join("")}
    ${festNavHtml()}
    <div class="side-fill"></div>`;
}
function tabbarHtml() {
  const kind = state.mode;
  // Home, Pick, Watchlist, Watched, More (Watching and Stats are under More, and on Home)
  const items = [["home", "home", "Home"], ["pick", "dice", "Pick"], ["watchlist", "list", "Watchlist"], ["watched", "check", "Watched"], ["more", "more", "More"]];
  return items.map(([t, ic, l]) => {
    const on = t === "home" ? state.view === "home" : t === "pick" ? state.view === "pick" : t === "more" ? state.moreOpen
      : state.view === "list" && state.tab[kind] === t;
    const n = t === "watchlist" ? pendingVotes(kind).length : 0;
    const action = t === "home" ? `data-action="navHome"` : t === "pick" ? `data-action="navPick"` : t === "more" ? `data-action="moreToggle"` : `data-action="nav" data-kind="${kind}" data-tab="${t}"`;
    return `<button class="${on ? "active" : ""}" ${action}>${icon(ic, 22)}<span>${l}</span>${n ? `<span class="badge">${n}</span>` : ""}</button>`;
  }).join("");
}
function modeSegHtml() {
  return KINDS.map((k) => {
    const n = k === state.mode ? 0 : pendingVotes(k).length;
    return `<button class="${k === state.mode ? "on" : ""}" data-action="mode" data-m="${k}">${icon(k === "tv" ? "tv" : "film", 16)} ${KIND_NAMES[k]}${n ? ` <span class="chip-count">${n}</span>` : ""}</button>`;
  }).join("");
}
function moreSheetHtml() {
  if (!state.moreOpen) return "";
  return `<div class="scrim" data-action="moreToggle"></div>
    <div class="more-sheet"><div class="handle"></div>
      <button class="nav" data-action="nav" data-kind="tv" data-tab="watching">${icon("play")}<span>Series I'm watching</span></button>
      <button class="nav" data-action="nav" data-kind="movie" data-tab="stats">${icon("chart")}<span>Movie statistics</span></button>
      <button class="nav" data-action="nav" data-kind="movie" data-tab="shorts">${icon("clap")}<span>Shorts</span></button>
      <button class="nav" data-action="nav" data-kind="movie" data-tab="plan">${icon("calendar")}<span>Movie plan</span></button>
      ${fest.list.length ? `<button class="nav" data-fa="nav">${icon("ticket")}<span>${esc(festName())}</span></button>` : ""}
      <p class="muted small">Signed in as ${esc(myName() || "")}</p>
    </div>`;
}
function pageTitle() {
  if (state.view === "home") return "What are we watching now?";
  if (state.view === "pick") return "Help me pick";
  if (state.view === "search") return "Search";
  if (state.view === "fest") return festName();
  return TAB_NAMES[state.tab[state.mode]] || "";
}

// Data updates can come in quick bursts (an import saves thousands of movies). Draw at most once per
// animation frame, and only every couple of seconds while an import is saving, so the browser keeps up.
let renderTimer = null;
// While the app updates things in the background after start, data changes are drawn at most every 1.5 s
// instead of once per series or movie. What you do yourself is still drawn right away.
let bgWork = 0, soonTimer = null;
function renderSoon() {
  if (!bgWork) return render();
  if (!soonTimer) soonTimer = setTimeout(() => { soonTimer = null; render(); }, 1500);
}
async function inBackground(job) {
  bgWork++;
  try { return await job(); } finally { bgWork--; render(); }
}
// While a dropdown is open, background updates (for example cast being filled in) wait until it closes.
// Otherwise the page is drawn again under it and the dropdown snaps shut.
let heldRender = false;
const dropdownOpen = () => {
  const a = document.activeElement;
  // also while you type a goal or pick an export date
  return (a?.tagName === "SELECT" || a?.matches?.("[data-goal], input[type=date], [data-short], #planQ, #fq, #fown input, .fmove input")) && !!$("#main")?.contains(a);
};
// The same while a finger or mouse button is down: a button drawn again between press and release
// never gets the click, so the menu felt dead while things were updated in the background.
let pressing = false;
document.addEventListener("pointerdown", () => { pressing = true; }, true);
const release = () => { if (!pressing) return; pressing = false; if (heldRender) { heldRender = false; setTimeout(render); } };
document.addEventListener("pointerup", () => setTimeout(release), true);
document.addEventListener("pointercancel", release, true);
// Only replace a part of the page when it has actually changed
const setHTML = (el, html) => { if (el && el.__html !== html) { el.innerHTML = html; el.__html = html; } };
function render() {
  if (renderTimer) return;
  const busy = typeof imp !== "undefined" && imp.phase === "applying";
  renderTimer = setTimeout(() => requestAnimationFrame(() => {
    renderTimer = null;
    if (dropdownOpen() || pressing) { heldRender = true; return; }
    renderNow();
  }), busy ? 2000 : 0);
}
document.addEventListener("focusout", (e) => {
  if (heldRender && (e.target.tagName === "SELECT" || e.target.tagName === "INPUT")) { heldRender = false; setTimeout(render); }
});
function renderNow() {
  if (!$("#main")) return;
  const kind = state.mode;
  const av = $(".avatar");
  if (av) av.textContent = (myName() || "?").slice(0, 1).toUpperCase();
  setHTML($("#side"), navHtml());
  setHTML($("#tabbar"), tabbarHtml());
  setHTML($("#modeSeg"), modeSegHtml());
  $("#modeSeg").hidden = state.view !== "list";
  document.body.dataset.view = state.view;
  document.body.dataset.tab = state.view === "list" ? state.tab[state.mode] : "";
  setHTML($("#moreSheet"), moreSheetHtml());
  $("#ptitle").textContent = pageTitle();
  $("#gsearchWrap").classList.toggle("open", state.searchOpen || !!state.gq);
  renderStarDialog();

  const main = $("#main");
  const tab = state.tab[kind];
  if (state.view === "home") renderHome();
  else if (state.view === "pick") renderPickPage();
  else if (state.view === "search") renderGlobalSearch();
  else if (state.view === "fest") renderFest();
  else if (!state.loaded[kind].mine || !state.loaded[kind].ours) main.innerHTML = `<div class="splash"><div class="spinner"></div></div>`;
  else if (state.err[kind]) renderDbNotice(main, kind);
  else if (tab === "watching") renderWatching(kind);
  else if (tab === "watched") renderWatched(kind);
  else if (tab === "stats") renderStats();
  else if (tab === "shorts") renderShorts();
  else if (tab === "plan") renderPlan();
  else renderWatchlist(kind);
  if (state.open) renderSheet();
  renderSettings();
}

function renderDbNotice(main, kind) {
  main.innerHTML = `<div class="notice">
    <h3>The database needs an update</h3>
    <p>The database rules in Firebase have to be updated before ${K[kind].nouns} work. Follow the steps Claude gave you for <b>Firebase → Firestore → Rules</b>, then reload the app.</p>
    <p class="muted small">${esc(state.err[kind].code || state.err[kind].message || "")}</p>
  </div>`;
}

// "My stuff | Our stuff" switch at the top of Watchlist and Watched
const pageH1 = (text) => `<h1 class="page-h1">${esc(text)}</h1>`;
function scopeSwitch(kind, tab) {
  const cur = state.scope[kind][tab];
  const pending = tab === "watchlist" ? pendingVotes(kind).length : 0;
  return `${pageH1(`${KIND_NAMES[kind]} · ${TAB_NAMES[tab]}`)}<div class="modes scope">${["mine", "ours"].map((s) => `
    <button class="${cur === s ? "on" : ""}" data-action="scope" data-s="${s}">${icon(s === "mine" ? "user" : "users", 16)} ${SCOPE_LABEL[s]}${s === "ours" && pending ? ` <span class="chip-count">${pending}</span>` : ""}</button>`).join("")}</div>`;
}

// ---------- Streaming services ----------
const myServices = () => ourServices(); // the same services for both of you
const servicesFor = (scope) => (scope === "ours" ? ourServices() : myServices());
const onServices = (x, set) => (x.providers?.stream || []).some((p) => set.has(p.id));

// ---------- Cards ----------
// Typical episode length (minutes): the middle value of the known episode runtimes
function episodeMinutes(x) {
  const rts = seasonsOf(x).flatMap((s) => s.rt || []).filter(Boolean).sort((a, b) => a - b);
  return rts.length ? rts[Math.floor(rts.length / 2)] : x.runtime || null;
}
// Movies: length of the movie. Series: length of an episode (what matters when you pick one).
const lengthOf = (kind, x) => (kind === "movie" ? x.runtime || null : episodeMinutes(x));
function seriesMeta(x) {
  const ns = seasonsOf(x).length, { total } = episodeCounts(x), m = episodeMinutes(x);
  return [ns && `${ns} season${ns === 1 ? "" : "s"}`, total && `${total} episodes`, m && `${m} min episodes`].filter(Boolean).join(" · ");
}
// Seen dates show the year unless it is this year.
const fmtSeen = (d) => fmtDate(d);
// Letterboxd-style stars: 3.5 -> ★★★½
const starText = (r) => (r ? "★".repeat(Math.floor(r)) + (r % 1 ? "½" : "") : "");

function card(kind, x, scope, { skip = false, label = null } = {}) {
  const id = x.tmdbId;
  const meta = kind === "movie"
    ? [x.runtime && fmtDuration(x.runtime), x.directors?.[0], ratingText(x)].filter(Boolean).join(" · ")
    : x.status === "want" ? seriesMeta(x) : "";
  let extra = "";
  const pills = [];
  if (label) pills.push(label);
  if (scope === "ours" && x.status === "want") {
    if (isOurs(x)) pills.push(`<span class="pill good">Watch together</span>`);
    if (isMaybeLater(x)) pills.push(`<span class="pill later">Maybe later</span>`);
    if (awaitsMyVote(x)) pills.push(`<span class="pill ask">Waiting for your vote</span>`);
    extra = interestRow(x);
  } else if (scope === "mine" && x.status === "want" && get(kind, "ours", id)) {
    pills.push(`<span class="pill later">Suggested</span>`);
  }
  if (scope === "mine" && x.rewatch) pills.push(`<span class="pill later">Watch again</span>`);
  // Your own plan (private): shown on your cards, also in Our stuff
  const pm = kind === "movie" ? get("movie", "mine", id) : null;
  if (pm?.plan && !planSeen(pm)) pills.push(`<span class="pill later">${pm.plan === "someday" ? "Planned: Someday" : `Planned: ${planMonth(pm.plan)}${pm.plan.slice(0, 4) !== String(new Date().getFullYear()) ? ` ${pm.plan.slice(0, 4)}` : ""}`}</span>`);
  if (!label && scope === "mine" && x.status === "want" && myInterest(x) < 2) pills.push(`<span class="pill">${myInterest(x) === 1 ? "Maybe" : "No thanks"}</span>`);
  if (kind === "tv" && x.status === "want") {
    if (isLimited(x)) pills.push(`<span class="pill later">Limited series</span>`);
    else if (x.ended) pills.push(`<span class="pill later">Finished</span>`);
  }
  if (scope === "mine" && x.status === "want" && othersWith(kind, id).length && !get(kind, "ours", id)) {
    pills.push(`<span class="pill good">${esc(othersWith(kind, id).join(" & "))} too</span>`);
  }
  if (kind === "tv" && scope === "ours" && isNew(x)) pills.unshift(`<span class="pill new">New</span>`);
  if (x.status === "watching" && kind === "tv") {
    const n = nextEp(x);
    const { total, seen } = episodeCounts(x);
    const pct = total ? Math.round((seen / total) * 100) : 0;
    extra += `
      <div class="next">${n ? `Next: <b>${epLabel(n)}</b>` : x.nextAir ? `Caught up · new episode ${fmtDate(x.nextAir.date)}` : x.ended ? "All episodes watched" : "Caught up · waiting for new episodes"}</div>
      <div class="bar"><span style="width:${pct}%"></span></div>
      ${n ? `<div class="muted small">${timeLeft(x)}</div>` : ""}`;
  } else if (isDone(kind, x)) {
    if (kind === "movie") {
      // Together on the latest viewing (or marked together before viewings had it)
      const together = scope === "mine" && (x.together || (get("movie", "ours", id)?.status === "seen" && !viewingsOf(x).some((v) => v.w)));
      extra += `<div class="small">${x.myRating && scope === "mine" ? `<span class="stars">${starText(x.myRating)}</span> ` : ""}<span class="muted">${scope === "ours" ? "Watched together" : viewDates(x).length > 1 ? "Last seen" : "Seen"}${x.seenAt ? ` ${fmtSeen(x.seenAt)}` : ""}${x.where && scope === "mine" ? ` · ${esc(x.where)}` : ""}${together ? " · together" : ""}</span></div>`;
    } else {
      extra += `<div class="muted small">${STATUS[x.status]}${x.status === "done" && !x.ended && x.nextAir ? ` · new season ${fmtDate(x.nextAir.date)}` : ""}</div>`;
    }
  } else if (scope === "mine" && x.tags?.length) {
    extra += `<div class="muted small">${esc(x.tags.join(" · "))}</div>`;
  }
  const quick = kind === "tv" && x.status === "watching" && nextEp(x)
    ? `<button class="quick" data-action="advance" data-kind="${kind}" data-scope="${scope}" data-id="${id}" aria-label="Mark next episode as watched">✓</button>` : "";
  const skipBtn = skip ? `<button class="quick ghost" data-action="skip" data-id="${id}" aria-label="Not tonight" title="Not tonight">✕</button>` : "";
  return `
    <article class="card show" data-action="open" data-kind="${kind}" data-id="${id}">
      <div class="poster">${x.poster ? `<img loading="lazy" src="${img(x.poster, "w185")}" alt="">` : K[kind].emoji}</div>
      <div class="info">
        <h3>${esc(titleOf(x))} <span class="muted year">${esc(yearShown(x))}</span></h3>
        ${meta ? `<div class="muted small">${esc(meta)}</div>` : ""}
        ${pills.join("")}
        ${extra}
        ${x.status === "want" || x.status === "watching" || x.rewatch ? providerLogos(x, 3, servicesFor(scope)) : ""}
      </div>
      ${quick}${skip ? `<div class="acts">${scope === "ours" ? starBtn(kind, x) : ""}${skipBtn}</div>` : scope === "ours" ? starBtn(kind, x) : ""}
    </article>`;
}

// How many of the extra filters (behind "Filters" on phones) are in use
const activeFilters = (f) => [f.both, (f.genres || []).filter(Boolean).length, (f.interest || "yes") !== "yes", f.lang && f.lang !== "any", f.tag].filter(Boolean).length;

// ---------- Genre filter: up to two genres that must both match ----------
const hasGenres = (x, gs) => gs.every((g) => (x.genres || []).includes(g));
function genreSelects(items, picked, change) {
  const all = [...new Set(items.flatMap((x) => x.genres || []))].sort((a, b) => a.localeCompare(b));
  if (!all.length) return "";
  const sel = (i, label) => `<select data-change="${change}" data-i="${i}" aria-label="${label}" class="${picked[i] ? "on" : ""}">
    <option value="">${label}</option>
    ${all.filter((g) => g === picked[i] || !picked.includes(g)).map((g) => `<option value="${esc(g)}" ${picked[i] === g ? "selected" : ""}>${esc(g)}</option>`).join("")}
  </select>`;
  return sel(0, "All genres") + (picked[0] ? sel(1, "+ genre") : "");
}

// ---------- Watchlist ----------
// Your watchlist: things you want to see, and seen movies you want to watch again (rewatch)
const myWatchlist = (kind) => list(kind, "mine").filter((x) => (x.status === "want" || x.rewatch) && !oursActive(kind, x.tmdbId));
// Your own interest in things on your watchlist: 2 Yes please (default), 1 Maybe, 0 No thanks (hidden, never removed)
const myInterest = (x) => x.myInterest ?? 2;
const INTEREST_VIEWS = [["yes", "Yes please"], ["maybe", "Yes please + Maybe"], ["maybeOnly", "Maybe only"], ["no", "No thanks"]];
const interestOk = (x, v) => {
  const i = myInterest(x);
  return v === "maybe" ? i >= 1 : v === "maybeOnly" ? i === 1 : v === "no" ? i === 0 : i === 2;
};
function myInterestRow(kind, mine) {
  const v = myInterest(mine);
  return `<div class="vote-row mine-interest"><span class="who">Your interest</span>
    <div class="vote-btns">${INTEREST.map((i) => `<button class="${v === i.v ? "on" : ""}" data-action="myInterest" data-v="${i.v}" title="${i.label}" aria-label="${i.label}">${thumbs(i.v)}<small>${i.label}</small></button>`).join("")}</div></div>`;
}

function renderWatchlist(kind) {
  const scope = state.scope[kind].watchlist;
  if (scope === "ours") return renderOurWatchlist(kind);
  const main = $("#main");
  const f = state.filters[kind];
  if (!$("#wlControls") || main.dataset.view !== `wl-${kind}`) {
    main.dataset.view = `wl-${kind}`;
    main.innerHTML = `
      ${scopeSwitch(kind, "watchlist")}
      <div id="news"></div>
      <div id="wlControls"></div>
      <div id="wlList"></div>`;
  }
  $("#news").innerHTML = newsBanner(kind);
  const svc = myServices();
  const all = myWatchlist(kind);
  let items = all;
  items = items.filter((x) => interestOk(x, f.interest || "yes"));
  const hiddenCount = all.length - items.length;
  if (f.onServices && svc) items = items.filter((x) => onServices(x, svc));
  if (f.tag) items = items.filter((x) => x.tags?.includes(f.tag));
  if (f.both) items = items.filter((x) => othersWith(kind, x.tmdbId).length && !get(kind, "ours", x.tmdbId));
  if (f.lang && f.lang !== "any") items = items.filter((x) => langOk(x, f.lang));
  const genres = (f.genres || []).filter(Boolean);
  if (genres.length) items = items.filter((x) => hasGenres(x, genres));
  const anyBoth = all.some((x) => othersWith(kind, x.tmdbId).length && !get(kind, "ours", x.tmdbId));
  const tags = [...new Set(all.flatMap((x) => x.tags || []))].sort((a, b) => a.localeCompare(b));
  const az = (a, b) => titleOf(a).localeCompare(titleOf(b));
  const missingLast = (va, vb, dir) => (va == null && vb == null ? 0 : va == null ? 1 : vb == null ? -1 : dir * (va - vb));
  const by = {
    added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
    addedOld: (a, b) => (a.addedAt || 0) - (b.addedAt || 0),
    short: (a, b) => missingLast(lengthOf(kind, a), lengthOf(kind, b), 1),
    long: (a, b) => missingLast(lengthOf(kind, a), lengthOf(kind, b), -1),
    az, za: (a, b) => az(b, a),
    newest: (a, b) => missingLast(yearNum(a), yearNum(b), -1) || az(a, b),
    oldest: (a, b) => missingLast(yearNum(a), yearNum(b), 1) || az(a, b),
    rating: (a, b) => weighted(b) - weighted(a),
    random: (a, b) => (shuffleKey.get(a.tmdbId) ?? 0) - (shuffleKey.get(b.tmdbId) ?? 0),
  }[f.sort === "title" ? "az" : f.sort] || ((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  if (f.sort === "random") for (const x of items) if (!shuffleKey.has(x.tmdbId)) shuffleKey.set(x.tmdbId, Math.random());
  items = [...items].sort(by);
  const noun = (n) => `${n} ${n === 1 ? K[kind].noun : K[kind].nouns}`;
  $("#wlControls").innerHTML = `
    <div class="controls ${state.filtersOpen ? "open" : ""}">
      <div class="ctl-row">
        <span class="ctl-label">Filter</span>
        ${svc ? `<button class="chip ${f.onServices ? "on" : ""}" data-action="onServices">On my services</button>` : ""}
        <button class="chip phone-only ${activeFilters(f) ? "on" : ""}" data-action="filtersToggle">Filters${activeFilters(f) ? ` (${activeFilters(f)})` : ""} ${state.filtersOpen ? "▴" : "▾"}</button>
        <span class="ctl-more">
        ${anyBoth || f.both ? `<button class="chip ${f.both ? "on" : ""}" data-action="bothFilter">Also on ${esc(otherNames())}'s list</button>` : ""}
        ${genreSelects(all, f.genres || [], "genre")}
        <select data-change="interest" aria-label="Your interest" class="${(f.interest || "yes") !== "yes" ? "on" : ""}">${INTEREST_VIEWS.map(([v, l]) => `<option value="${v}" ${(f.interest || "yes") === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <select data-change="lang" aria-label="Language" class="${f.lang && f.lang !== "any" ? "on" : ""}">${LANGS.map(([v, l]) => `<option value="${v}" ${(f.lang || "any") === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        ${tags.length ? `<select data-change="tagFilter" aria-label="Filter by label" class="${f.tag ? "on" : ""}">
          <option value="">All labels</option>
          ${tags.map((tg) => `<option value="${esc(tg)}" ${f.tag === tg ? "selected" : ""}>${esc(tg)}</option>`).join("")}
        </select>` : ""}
        </span>
      </div>
      <div class="ctl-row">
        <span class="ctl-label">Sort</span>
        <select data-change="sort" aria-label="Sort">${SORTS.map(([k, l]) => `<option value="${k}" ${f.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        ${f.sort === "random" ? `<button class="chip small" data-action="reshuffle">${icon("shuffle", 14)} Shuffle again</button>` : ""}
      </div>
    </div>
    <p class="muted small count">${noun(items.length)}${hiddenCount ? ` · ${hiddenCount} hidden by your interest` : ""}${!svc ? ` · <a href="#" data-action="menu">Pick your streaming services</a> to filter by them` : ""}</p>`;
  const shown = items.slice(0, f.limit);
  $("#wlList").innerHTML = items.length
    ? `<div class="list">${shown.map((x) => card(kind, x, "mine")).join("")}</div>
       ${items.length > shown.length ? `<button class="btn wide" data-action="more">Show more (${items.length - shown.length} left)</button>` : ""}`
    : `<p class="empty">${all.length ? "Nothing matches." : `Your watchlist is empty. Tap <b>Search</b> to add ${K[kind].nouns}.`}</p>`;
}

function renderOurWatchlist(kind) {
  const main = $("#main");
  main.dataset.view = `owl-${kind}`;
  let f = state.ourFilter[kind];
  let items = list(kind, "ours").filter((x) => x.status === "want");
  if (f === "both") items = items.filter(isOurs);
  if (f === "later") items = items.filter(isMaybeLater);
  if (f === "pending" && !pendingVotes(kind).length) f = state.ourFilter[kind] = "all"; // all voted: show everything
  if (f === "pending") items = items.filter(awaitsMyVote);
  if (f === "theirs") items = items.filter(awaitsOthers);
  items.sort((a, b) => isOurs(b) - isOurs(a) || isMaybeLater(b) - isMaybeLater(a) || interestScore(b) - interestScore(a) || (b.suggestedAt || b.addedAt || 0) - (a.suggestedAt || a.addedAt || 0));
  const pending = pendingVotes(kind).length;
  const theirs = list(kind, "ours").filter((x) => x.status === "want" && awaitsOthers(x)).length;
  const chips = [["all", "All"], ["both", "Watch together"], ["later", "Maybe later"], ["pending", "Waiting for me"], ["theirs", `Waiting for ${otherNames() || "the other one"}`]]
    .map(([k, l]) => `<button class="chip ${f === k ? "on" : ""}" data-action="ourFilter" data-f="${esc(k)}">${esc(l)}${k === "pending" && pending ? ` <span class="chip-count">${pending}</span>` : ""}${k === "theirs" && theirs ? ` <span class="muted">${theirs}</span>` : ""}</button>`).join("");
  const empty = f === "all"
    ? `Nothing shared yet. Open a ${K[kind].noun} in My stuff and tap <b>Suggest to ${esc(otherNames() || "watch together")}</b>.`
    : "Nothing matches this filter.";
  // Up next: what you have starred (up to 3 each), first what you both starred
  let upNext = "";
  if (f === "all") {
    const starred = items.filter((x) => starCount(x)).sort((a, b) => starCount(b) - starCount(a) || thumbsTotal(b) - thumbsTotal(a));
    items = items.filter((x) => !starCount(x));
    const mineN = myStars(kind).length;
    upNext = `<div class="sec2">${icon("star", 16)} Up next <span>· your stars: ${mineN} of ${MAX_STARS}</span></div>
      ${starred.length ? `<div class="rank">${starred.map((x, i) => {
        const who = members().filter((m) => x.stars?.[m.uid]);
        const note = who.length > 1 ? "Starred by both" : who[0]?.uid === state.user.uid ? `Your star · ${thumbsTotal(x)} thumbs` : `${esc(who[0]?.name || "")}'s star · ${thumbsTotal(x)} thumbs`;
        return `<div class="ritem" data-action="open" data-kind="${kind}" data-id="${x.tmdbId}">
          <div class="rnum ${who.length > 1 || i < 2 ? "first" : ""}">${i + 1}</div>
          <div class="mini">${x.poster ? `<img loading="lazy" src="${img(x.poster, "w92")}" alt="">` : ""}</div>
          <div class="rtext"><b>${esc(titleOf(x))}</b><div class="muted small">${note}</div></div>
          <div class="pins">${who.map((m) => `<span class="pin">${icon("star", 12)} ${esc(m.name.slice(0, 1))}</span>`).join("")}</div>
        </div>`;
      }).join("")}</div>`
      : `<p class="muted small hint">Give something two thumbs and tap its star to put it here. You each have ${MAX_STARS} stars.</p>`}
      <div class="sec2">Everything else <span>· sorted by thumbs</span></div>`;
  }
  main.innerHTML = `${scopeSwitch(kind, "watchlist")}<div class="chips">${chips}</div>${upNext}`
    + (items.length ? `<div class="list">${items.map((x) => card(kind, x, "ours")).join("")}</div>` : `<p class="empty">${upNext && f === "all" && list(kind, "ours").some((x) => x.status === "want") ? "Everything is in Up next." : empty}</p>`);
}

// ---------- Help me pick ----------
function pickCandidates(kind, scope) {
  const p = state.pick[kind];
  const svc = servicesFor(scope);
  const pool = scope === "mine"
    ? myWatchlist(kind).filter((x) => myInterest(x) === 2 || (state.pick[kind].maybes && myInterest(x) === 1))
    : list(kind, "ours").filter((x) => x.status === "want" && !members().some((m) => x.interest?.[m.uid] === 0));
  return pool.filter((x) => {
    if (p.skipped.has(x.tmdbId)) return false;
    const len = lengthOf(kind, x);
    if (p.time !== "any" && !(len && len <= Number(p.time))) return false;
    if (!langOk(x, p.lang)) return false;
    if (p.moods.length) { const ms = moodsOf(x); if (!p.moods.every((m) => ms.includes(m))) return false; }
    if (p.decades.length && !p.decades.includes(decadeOf(x))) return false;
    if (kind === "tv" && p.limited && !isLimited(x)) return false;
    if (kind === "tv" && p.finished && !x.ended) return false;
    // If you want to watch something now, it has to be on your services (or ours, for Our stuff)
    if (svc && !onServices(x, svc)) return false;
    return true;
  });
}
function doPick(kind, scope) {
  const c = pickCandidates(kind, scope);
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  if (scope === "ours") c.sort((a, b) => starCount(b) - starCount(a)); // Up next first
  if (kind === "movie" && scope === "mine") { const k = planKey(); c.sort((a, b) => (b.plan === k) - (a.plan === k)); } // this month's plan first
  state.pick[kind].results = c.slice(0, 3).map((x) => x.tmdbId);
}
function renderPick(kind, scope) {
  const box = $("#pick");
  if (!box) return;
  const p = state.pick[kind];
  const noun = K[kind].noun;
  if (!p.open) {
    box.innerHTML = `<button class="btn primary wide pickbtn" data-action="pickOpen">${icon("dice")} Help me pick ${kind === "tv" ? "a series" : "a movie"}${scope === "ours" ? " for us" : ""}</button>`;
    return;
  }
  const svc = servicesFor(scope);
  const n = pickCandidates(kind, scope).length;
  const results = (p.results || []).map((id) => get(kind, scope, id)).filter((x) => x && (x.status === "want" || x.rewatch) && !p.skipped.has(x.tmdbId));
  const chip = (key, val, label) => `<button class="chip ${p[key] === val ? "on" : ""}" data-action="pickSet" data-k="${key}" data-v="${val}">${label}</button>`;
  box.innerHTML = `
    <section class="pick">
      <div class="pick-label">How much time?</div>
      <div class="chips">${TIMES[kind].map(([v, l]) => chip("time", v, l)).join("")}</div>
      <div class="pick-label">Language?</div>
      <div class="chips">${LANGS.map(([v, l]) => chip("lang", v, l.replace("Any language", "Any"))).join("")}</div>
      <div class="pick-label">What mood?</div>
      <div class="chips"><button class="chip ${p.moods.length ? "" : "on"}" data-action="pickMood" data-v="">Anything</button>${Object.entries(MOODS).map(([k, m]) => `<button class="chip ${p.moods.includes(k) ? "on" : ""}" data-action="pickMood" data-v="${k}">${m.label}</button>`).join("")}</div>
      <div class="pick-label">Which decade? <span class="small">· pick one or more</span></div>
      <div class="chips"><button class="chip ${p.decades.length ? "" : "on"}" data-action="pickDecade" data-v="">Any</button>${DECADES.map(([k, l]) => `<button class="chip ${p.decades.includes(k) ? "on" : ""}" data-action="pickDecade" data-v="${k}">${l}</button>`).join("")}</div>
      ${kind === "tv" ? `<div class="pick-label">What kind?</div><div class="chips">
        <button class="chip ${p.limited ? "on" : ""}" data-action="pickToggle" data-k="limited">Limited series</button>
        <button class="chip ${p.finished ? "on" : ""}" data-action="pickToggle" data-k="finished">Finished</button></div>` : ""}
      ${scope === "mine" ? `<div class="chips"><button class="chip ${p.maybes ? "on" : ""}" data-action="pickToggle" data-k="maybes">Include maybes</button></div>` : ""}
      <p class="muted small">${svc ? `Only ${scope === "ours" ? "things on your shared services" : "things on your services"}.` : `<a href="#" data-action="menu">Pick your streaming services</a> to only get things you can watch.`}</p>
      <button class="btn primary wide" data-action="pick" data-scope="${scope}" ${n ? "" : "disabled"}>${icon("dice")} ${results.length ? "Pick again" : "Pick 3"}</button>
      <p class="muted small">${n} ${n === 1 ? noun : K[kind].nouns} match${scope === "ours" && list(kind, "ours").some((x) => starCount(x)) ? " · Up next comes first" : ""}${kind === "movie" && scope === "mine" && pickCandidates(kind, scope).some((x) => x.plan === planKey()) ? ` · ${planMonth(planKey())}'s plan comes first` : ""}.${p.skipped.size ? ` ${p.skipped.size} not tonight (until 05:00) · <a href="#" data-action="unskip">bring back</a>` : ""}</p>
      ${results.length ? `<div class="list">${results.map((x) => card(kind, x, scope, { skip: true })).join("")}</div><p class="muted small">Tap ✕ for “not tonight”.</p>` : ""}
    </section>`;
}

// ---------- Home: what is going on right now ----------
function renderHome() {
  const main = $("#main");
  main.dataset.view = "home";
  if (!KINDS.every((k) => state.loaded[k].mine && state.loaded[k].ours)) { main.innerHTML = `<div class="splash"><div class="spinner"></div></div>`; return; }
  const h = new Date().getHours();
  const greet = h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const sections = [];
  const plan = planHomeHtml();
  if (plan.sec) sections.push(plan.sec);

  // Waiting for your vote
  const pend = KINDS.map((k) => [k, pendingVotes(k).length]).filter(([, n]) => n);
  if (pend.length) sections.push(`<section class="hsec">
    <h2>${icon("users", 18)} Waiting for your vote</h2>
    <div class="hbtns">${pend.map(([k, n]) => `<button class="hbtn" data-action="homePending" data-kind="${k}"><b>${n}</b> ${n === 1 ? (k === "tv" ? "series" : "movie") : KIND_NAMES[k].toLowerCase()} from ${esc(otherNames() || "the other one")}</button>`).join("")}</div>
  </section>`);

  // Continue watching (series)
  // Only what you are actively watching: an episode marked in the last 7 days
  const active = (x) => Date.now() - lastWatched(x) < 7 * DAY;
  const watching = [...list("tv", "ours").filter((x) => x.status === "watching" && !caughtUp(x)).map((x) => [x, "ours"]),
    ...list("tv", "mine").filter((x) => x.status === "watching" && !caughtUp(x) && !oursActive("tv", x.tmdbId)).map((x) => [x, "mine"])]
    .filter(([x]) => active(x))
    .sort(([a], [b]) => lastWatched(b) - lastWatched(a));
  if (watching.length) sections.push(`<section class="hsec wide">
    <h2>${icon("play", 18)} Continue watching <button class="btn link small" data-action="nav" data-kind="tv" data-tab="watching">All</button></h2>
    <div class="list">${watching.slice(0, 4).map(([x, sc]) => card("tv", x, sc, { label: sc === "ours" ? `<span class="pill good">Together</span>` : `<span class="pill later">Just me</span>` })).join("")}</div>
  </section>`);

  // Up next (starred, both kinds)
  const starred = KINDS.flatMap((k) => list(k, "ours").filter((x) => x.status === "want" && starCount(x)).map((x) => [k, x]))
    .sort(([, a], [, b]) => starCount(b) - starCount(a) || thumbsTotal(b) - thumbsTotal(a));
  if (starred.length) sections.push(`<section class="hsec">
    <h2>${icon("star", 18)} Up next</h2>
    <div class="rank">${starred.slice(0, 6).map(([k, x], i) => `<div class="ritem" data-action="open" data-kind="${k}" data-id="${x.tmdbId}">
      <div class="rnum ${starCount(x) > 1 ? "first" : ""}">${i + 1}</div>
      <div class="mini">${x.poster ? `<img loading="lazy" src="${img(x.poster, "w92")}" alt="">` : ""}</div>
      <div class="rtext"><b>${esc(titleOf(x))}</b><div class="muted small">${k === "tv" ? "Series" : "Movie"} · ${starCount(x) > 1 ? "Two votes" : "One vote"}</div></div>
    </div>`).join("")}</div>
  </section>`);

  // New episodes in the coming week
  const soon = Date.now() + 8 * DAY;
  const eps = [...list("tv", "ours").map((x) => [x, "ours"]), ...list("tv", "mine").filter((x) => !get("tv", "ours", x.tmdbId)).map((x) => [x, "mine"])]
    .filter(([x]) => (x.status === "watching" || x.status === "want") && x.nextAir?.date && new Date(x.nextAir.date).getTime() >= Date.now() - DAY && new Date(x.nextAir.date).getTime() <= soon)
    // Dismissed series stay away, unless you are actively watching them
    .filter(([x]) => { const h = epsHidden()[x.tmdbId]; return !h || (active(x) && h !== epKey(x.nextAir)); })
    .sort(([a], [b]) => a.nextAir.date.localeCompare(b.nextAir.date));
  if (eps.length) sections.push(`<section class="hsec">
    <h2>${icon("tv", 18)} New episodes this week <button class="btn link small" data-action="dismissEps" data-ids="${eps.map(([x]) => `${x.tmdbId}:${epKey(x.nextAir)}`).join(",")}">Dismiss</button></h2>
    <ul class="hlist">${eps.map(([x]) => `<li data-action="open" data-kind="tv" data-id="${x.tmdbId}"><b>${esc(titleOf(x))}</b> <span class="muted">${epLabel(x.nextAir)} · ${fmtDate(x.nextAir.date)}</span></li>`).join("")}</ul>
  </section>`);

  // New on your services
  const news = newOnServices();
  if (news.length) sections.push(`<section class="hsec">
    <h2>${icon("bulb", 18)} New on your services <button class="btn link small" data-action="dismissNews" data-kind="all">Dismiss</button></h2>
    <ul class="hlist">${news.slice(0, 8).map(([k, x]) => `<li data-action="open" data-kind="${k}" data-id="${x.tmdbId}"><b>${esc(titleOf(x))}</b> <span class="muted">on ${esc(x.newOn.names.join(", "))}</span></li>`).join("")}</ul>
  </section>`);

  // Your movie goals for this year
  if (goalsMine()) sections.push(`<section class="hsec goals-box">
    <h2>${icon("target", 18)} Goals ${GOALS_YEAR()}${new Date().getFullYear() < GOALS_YEAR() ? ` <span class="muted small">preview on ${new Date().getFullYear()}</span>` : ""} <button class="btn link small" data-action="nav" data-kind="movie" data-tab="stats">Statistics</button></h2>
    ${goalsHtml(new Date().getFullYear())}
  </section>`);

  main.innerHTML = `
    <div class="home-hero">
      <div><h1 class="hello">${greet}, ${esc(myName() || "")}</h1>
      <p class="muted">${new Date().toLocaleDateString("en-GB", { weekday: "long" })} ${fmtDate(Date.now())}</p></div>
    </div>
    ${plan.ask}
    <div class="home-grid">${sections.join("")}</div>`;
}

// The Help me pick page: a movie or a series, for me or for both of us
function renderPickPage() {
  const main = $("#main");
  main.dataset.view = "pick";
  const kind = state.pickKind, scope = state.pickScope;
  state.pick[kind].open = true;
  main.innerHTML = `
    ${pageH1("Help me pick")}
    <p class="muted sub">What are we watching tonight?</p>
    <div class="big2">
      <button class="${kind === "movie" ? "on" : ""}" data-action="pickKind" data-k="movie">${icon("film")} A movie</button>
      <button class="${kind === "tv" ? "on" : ""}" data-action="pickKind" data-k="tv">${icon("tv")} A series</button>
    </div>
    <div class="big2">
      <button class="${scope === "mine" ? "on" : ""}" data-action="pickScope" data-s="mine">${icon("user")} Just me</button>
      <button class="${scope === "ours" ? "on" : ""}" data-action="pickScope" data-s="ours">${icon("users")} Both of us</button>
    </div>
    <div id="pick"></div>`;
  renderPick(kind, scope);
}

// ---------- Watching (series) ----------
function renderWatching(kind) {
  const main = $("#main");
  main.dataset.view = "watching";
  const ours = list(kind, "ours").filter((x) => x.status === "watching" && !caughtUp(x));
  const mine = list(kind, "mine").filter((x) => x.status === "watching" && !caughtUp(x) && !oursActive(kind, x.tmdbId));
  const items = [...ours.map((x) => [x, "ours"]), ...mine.map((x) => [x, "mine"])]
    .sort(([a], [b]) => lastWatched(b) - lastWatched(a));
  main.innerHTML = pageH1("Series · Watching") + (items.length
    ? `<div class="list">${items.map(([x, s]) => card(kind, x, s, { label: s === "ours" ? `<span class="pill good">Together</span>` : `<span class="pill later">Just me</span>` })).join("")}</div>`
    : `<p class="empty">Nothing on right now. Pick a series from <b>Watchlist</b>.</p>`);
}

// ---------- Watched ----------
function renderWatched(kind) {
  const main = $("#main");
  main.dataset.view = `watched-${kind}`;
  const scope = state.scope[kind].watched;
  const all = list(kind, scope);
  let html = scopeSwitch(kind, "watched");
  if (kind === "tv") {
    // Caught-up series wait here until new episodes air, then move back to Watching.
    const waiting = all.filter((x) => caughtUp(x) && (scope === "ours" || !oursActive(kind, x.tmdbId)))
      .sort((a, b) => (a.nextAir?.date || "9999").localeCompare(b.nextAir?.date || "9999"));
    const finished = all.filter((x) => isDone(kind, x)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (waiting.length) html += `<h2 class="section">Waiting for new episodes</h2><div class="list">${waiting.map((x) => card(kind, x, scope, { label: scope === "mine" ? "" : null })).join("")}</div>`;
    if (finished.length) html += `${waiting.length ? `<h2 class="section">Finished</h2>` : ""}<div class="list">${finished.slice(0, state.watchedLimit).map((x) => card(kind, x, scope)).join("")}</div>`
      + (finished.length > state.watchedLimit ? `<button class="btn wide" data-action="watchedMore">Show more</button>` : "");
    if (!waiting.length && !finished.length) html += `<p class="empty">${scope === "ours" ? "Series you finish together end up here." : "Series you have finished end up here."}</p>`;
  } else {
    const wtags = scope === "mine" ? [...new Set(all.filter((x) => x.status === "seen").flatMap((x) => x.tags || []))].sort((a, b) => a.localeCompare(b)) : [];
    const wtag = state.filters.movie.watchedTag;
    const wgen = (state.filters.movie.watchedGenres || []).filter(Boolean);
    const seenAll = all.filter((x) => x.status === "seen");
    const seen = seenAll.filter((x) => (!wtag || x.tags?.includes(wtag)) && hasGenres(x, wgen)).sort((a, b) => (b.seenAt || 0) - (a.seenAt || 0));
    if (scope === "mine") html += `<div class="controls"><div class="ctl-row"><span class="ctl-label">Filter</span>
      ${genreSelects(seenAll, state.filters.movie.watchedGenres || [], "watchedGenre")}
      ${wtags.length ? `<select data-change="watchedTag" aria-label="Filter by label" class="${wtag ? "on" : ""}"><option value="">All labels</option>
      ${wtags.map((tg) => `<option value="${esc(tg)}" ${wtag === tg ? "selected" : ""}>${esc(tg)}</option>`).join("")}</select>` : ""}</div></div>`;
    const year = new Date().getFullYear();
    const thisYear = seen.filter((x) => x.seenAt && new Date(x.seenAt).getFullYear() === year).length;
    html += seen.length
      ? `<p class="muted small count">${seen.length} movie${seen.length === 1 ? "" : "s"} ${scope === "ours" ? "watched together" : "seen"} · ${thisYear} in ${year}</p>
         <div class="list">${seen.slice(0, state.watchedLimit).map((x) => card(kind, x, scope)).join("")}</div>
         ${seen.length > state.watchedLimit ? `<button class="btn wide" data-action="watchedMore">Show more</button>` : ""}`
      : `<p class="empty">${scope === "ours" ? "Movies you watch together end up here." : "Movies you have seen end up here. Open a movie and tap <b>Mark as seen</b>."}</p>`;
  }
  main.innerHTML = html;
}

// ---------- Search ----------
let searchTimer;
function renderSearch(kind) {
  const main = $("#main");
  const s = state.search[kind];
  if (!$("#searchInput") || main.dataset.view !== `search-${kind}`) {
    main.dataset.view = `search-${kind}`;
    main.innerHTML = `
      <div class="searchbar"><input id="searchInput" type="search" placeholder="Search ${kind === "tv" ? "series" : "movies"}: title, director, actor, label…" autocomplete="off" value="${esc(s.q)}"></div>
      <div id="results"></div>`;
    $("#searchInput").oninput = (e) => {
      s.q = e.target.value;
      renderResults(kind); // your own lists answer at once
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => doSearch(kind), 350);
    };
    if (!s.trending) {
      tmdb(`/trending/${K[kind].path}/week`)
        .then((d) => { s.trending = d.results || []; renderResults(kind); })
        .catch((err) => { const b = $("#results"); if (b) b.innerHTML = `<p class="error">Could not reach TMDB (${esc(err.message)}).</p>`; });
    }
  }
  renderResults(kind);
}
async function doSearch(kind) {
  const s = state.search[kind];
  const q = s.q.trim();
  if (!q) { s.results = null; return renderResults(kind); }
  s.loading = true; renderResults(kind);
  try {
    const d = await tmdb(`/search/${K[kind].path}`, { query: q, include_adult: "false" });
    if (q !== s.q.trim()) return;
    s.results = d.results || [];
  } catch (err) { toast("Search failed: " + err.message); }
  s.loading = false; renderResults(kind);
}
// One search: everything in your lists (title, director, creator, actor, label, genre) and new things on TMDB
const haystack = (x) => [titleOf(x), x.originalTitle, x.originalName, ...(x.directors || []), ...(x.creators || []),
  ...(x.cast || []).map((c) => c.name), ...(x.tags || []), ...(x.genres || [])].filter(Boolean).join(" · ").toLowerCase();
function whereLabel(kind, x, scope) {
  if (scope === "ours") return x.status === "want" ? "Our stuff" : x.status === "watching" ? "Watching together" : "Watched together";
  if (x.status === "want") return ["Watchlist · No thanks", "Watchlist · Maybe", "Watchlist"][myInterest(x)];
  if (x.status === "watching") return "Watching";
  return x.status === "dropped" ? "Dropped" : x.rewatch ? "Watched · on your watchlist again" : "Watched";
}
function localMatches(kind, q) {
  const seen = new Set(), out = [];
  for (const scope of ["mine", "ours"]) {
    for (const x of list(kind, scope)) {
      if (seen.has(x.tmdbId) || !haystack(x).includes(q)) continue;
      seen.add(x.tmdbId);
      out.push([x, scope]);
    }
  }
  // Title matches first, then newest additions
  return out.sort(([a], [b]) => (titleOf(b).toLowerCase().includes(q) - titleOf(a).toLowerCase().includes(q)) || (b.addedAt || 0) - (a.addedAt || 0));
}
function renderResults(kind) {
  const box = $("#results");
  if (!box || state.mode !== kind) return;
  const { results, trending, loading } = state.search[kind];
  const q = state.search[kind].q.trim().toLowerCase();
  const local = q.length >= 2 ? localMatches(kind, q) : [];
  const localHtml = local.length ? `<h2 class="section">In your lists (${local.length})</h2>
    <div class="list">${local.slice(0, 40).map(([x, scope]) => card(kind, x, scope, { label: `<span class="pill later">${esc(whereLabel(kind, x, scope))}</span>` })).join("")}</div>
    ${local.length > 40 ? `<p class="muted small">Showing 40 of ${local.length}. Type more to narrow it down.</p>` : ""}` : "";
  const items = (results ?? trending)?.filter((r) => !(q && (get(kind, "mine", r.id) || get(kind, "ours", r.id))));
  if ((loading && !results) || !items) { box.innerHTML = localHtml + `<div class="splash small"><div class="spinner"></div></div>`; return; }
  if (!items.length) { box.innerHTML = localHtml || `<p class="empty">No results.</p>`; return; }
  box.innerHTML = `${localHtml}${results ? `<h2 class="section">On TMDB</h2>` : `<h2 class="section">Popular this week</h2>`}
    <div class="list">${items.slice(0, 20).map((r) => {
      const have = get(kind, "mine", r.id) || get(kind, "ours", r.id);
      return `
      <article class="card show result" data-action="open" data-kind="${kind}" data-id="${r.id}">
        <div class="poster">${r.poster_path ? `<img loading="lazy" src="${img(r.poster_path, "w185")}" alt="">` : K[kind].emoji}</div>
        <div class="info">
          <h3>${esc(r.name || r.title)} <span class="muted year">${esc((r.first_air_date || r.release_date || "").slice(0, 4))}</span></h3>
          <p class="overview clamp">${esc(r.overview || "")}</p>
        </div>
        ${have
          ? `<button class="add done" data-action="open" data-kind="${kind}" data-id="${r.id}" aria-label="Show">✓</button>`
          : `<button class="add" data-action="add" data-kind="${kind}" data-id="${r.id}" aria-label="Add to my watchlist">＋</button>`}
      </article>`;
    }).join("")}</div>
    <p class="attribution">Data from TMDB. Streaming info from JustWatch.</p>`;
}

// ---------- The search box at the top: both series and movies ----------
let gTimer;
function onGlobalSearch(value) {
  state.gq = value;
  const q = value.trim();
  if (!q) { state.view = state.view === "search" ? "list" : state.view; state.gres = { movie: null, tv: null, loading: false }; return render(); }
  state.view = "search";
  render();
  clearTimeout(gTimer);
  gTimer = setTimeout(async () => {
    state.gres.loading = true;
    try {
      const [mv, tv] = await Promise.all(["movie", "tv"].map((k) => tmdb(`/search/${K[k].path}`, { query: q, include_adult: "false" })));
      if (q !== state.gq.trim()) return;
      state.gres = { movie: mv.results || [], tv: tv.results || [], loading: false };
    } catch (err) { state.gres.loading = false; toast("Search failed: " + err.message); }
    render();
  }, 350);
}
function tmdbCard(kind, r) {
  return `
      <article class="card show result" data-action="open" data-kind="${kind}" data-id="${r.id}">
        <div class="poster">${r.poster_path ? `<img loading="lazy" src="${img(r.poster_path, "w185")}" alt="">` : K[kind].emoji}</div>
        <div class="info">
          <h3>${esc(r.name || r.title)} <span class="muted year">${esc((r.first_air_date || r.release_date || "").slice(0, 4))}</span></h3>
          <div class="muted small">${KIND_NAMES[kind] === "Series" ? "Series" : "Movie"}</div>
          <p class="overview clamp">${esc(r.overview || "")}</p>
        </div>
        <button class="add" data-action="add" data-kind="${kind}" data-id="${r.id}" aria-label="Add to my watchlist">＋</button>
      </article>`;
}
function renderGlobalSearch() {
  const main = $("#main");
  main.dataset.view = "gsearch";
  const q = state.gq.trim().toLowerCase();
  const local = q.length >= 2 ? KINDS.flatMap((k) => localMatches(k, q).map(([x, scope]) => [k, x, scope])) : [];
  const mine = local.length ? `<h2 class="section">In your lists (${local.length})</h2>
    <div class="list">${local.slice(0, 40).map(([k, x, scope]) => card(k, x, scope, { label: `<span class="pill later">${KIND_NAMES[k] === "Series" ? "Series" : "Movie"} · ${esc(whereLabel(k, x, scope))}</span>` })).join("")}</div>
    ${local.length > 40 ? `<p class="muted small">Showing 40 of ${local.length}. Type more to narrow it down.</p>` : ""}` : "";
  const fresh = (k) => (state.gres[k] || []).filter((r) => !get(k, "mine", r.id) && !get(k, "ours", r.id));
  // Movies and series mixed, best known first, so a famous series is not hidden under many small films
  const mixed = state.gres.movie ? [...fresh("movie").map((r) => ["movie", r]), ...fresh("tv").map((r) => ["tv", r])]
    .sort(([, a], [, b]) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 20) : [];
  const tm = state.gres.movie
    ? (mixed.length ? `<h2 class="section">On TMDB</h2><div class="list">${mixed.map(([k, r]) => tmdbCard(k, r)).join("")}</div>` : "")
    : `<div class="splash small"><div class="spinner"></div></div>`;
  main.innerHTML = `${pageH1(`Search: ${state.gq.trim()}`)}${mine}${tm}
    ${state.gres.movie && !local.length && !mixed.length ? `<p class="empty">No results.</p>` : ""}
    <p class="attribution">Data from TMDB. Streaming info from JustWatch.</p>`;
}

// ---------- Star dialog (a fourth star) ----------
function renderStarDialog() {
  const box = $("#dialog");
  if (!box) return;
  const d = state.starDialog;
  if (!d) { box.innerHTML = ""; return; }
  const target = get(d.kind, "ours", d.id);
  box.innerHTML = `<div class="scrim" data-action="starCancel"></div>
    <div class="dialog" role="dialog" aria-label="You already have ${MAX_STARS} stars">
      <h3>You already have ${MAX_STARS} stars</h3>
      <p>Remove one to give your star to <b>${esc(titleOf(target || {}))}</b>.</p>
      ${myStars(d.kind).map((x) => `<div class="drow"><div class="mini">${x.poster ? `<img src="${img(x.poster, "w92")}" alt="">` : ""}</div><span>${esc(titleOf(x))}</span>
        <button class="rm" data-action="starSwap" data-rm="${x.tmdbId}">Remove</button></div>`).join("")}
      <button class="btn wide" data-action="starCancel">Cancel</button>
    </div>`;
}

// ---------- Detail sheet ----------
function openSheet(kind, id) {
  id = String(id);
  state.open = { kind, id }; labelsOpen = false;
  state.preview = null;
  planState.pickFor = null;
  const mineNew = get(kind, "mine", id);
  if (mineNew?.newOn) updateDoc(ref(kind, "mine", id), { newOn: deleteField() }).catch(() => {}); // seen it: no longer new
  const o = kind === "tv" && get(kind, "ours", id);
  if (o && isNew(o)) updateDoc(ref(kind, "ours", id), clearNew("ours", o)).catch(() => {});
  const x = get(kind, activeScope(kind, id) || "mine", id);
  state.sheetSeason = kind === "tv" && x ? (nextEp(x)?.s || x.progress?.s || seasonsOf(x)[0]?.n || 1) : null;
  history.pushState({ sheet: id }, "");
  $("#sheet").hidden = false;
  document.body.classList.add("noscroll");
  renderSheet();
  $("#sheet").scrollTop = 0;
  for (const scope of ["mine", "ours"]) {
    const c = get(kind, scope, id);
    if (c && K[kind].stale(c, 3 * DAY)) K[kind].fetch(id).then((d) => updateDoc(ref(kind, scope, id), d)).catch(() => {});
  }
  if (!get(kind, "mine", id) && !get(kind, "ours", id)) {
    K[kind].fetch(id)
      .then((d) => { if (state.open?.id === id) { state.preview = d; state.sheetSeason = seasonsOf(d)[0]?.n || null; renderSheet(); } })
      .catch((err) => { toast("Could not load: " + err.message); if (state.open?.id === id) history.back(); });
  }
}
function closeSheet() {
  state.open = null;
  state.preview = null;
  $("#sheet").hidden = true;
  $("#sheet").innerHTML = "";
  document.body.classList.remove("noscroll");
}
window.addEventListener("popstate", () => {
  if (settingsOpen) closeSettings();
  else if (state.open) closeSheet();
});

function movieStars(r) {
  return `<div class="rate">${[1, 2, 3, 4, 5].map((n) => {
    const cls = r >= n ? "full" : r >= n - 0.5 ? "half" : "";
    return `<button class="star ${cls}" data-action="rate" data-n="${n}" aria-label="${n} stars">★</button>`;
  }).join("")}</div>`;
}

const STATUS_BTNS = { tv: [["want", "Watchlist"], ["watching", "Watching"], ["done", "Finished"], ["dropped", "Dropped"]] };

// "Where did you watch it?": a dropdown with the places you have used before, and "New place…" last
function whereField(cur) {
  const places = [...new Set(list("movie", "mine").map((m) => m.where).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
  return `<select id="whereSel" class="field">
      <option value="" ${cur ? "" : "selected"}>Not set</option>
      ${places.map((w) => `<option value="${esc(w)}" ${w === cur ? "selected" : ""}>${esc(w)}</option>`).join("")}
      <option value="__new">New place…</option>
    </select>
    <input id="whereText" class="where-new" hidden placeholder="Name of the new place, for example Bio, Roy" autocomplete="off">`;
}
// A place is saved as soon as you pick it (or when you leave the field for a new place)
document.addEventListener("change", (e) => {
  const id = state.open?.id;
  if (!id || (e.target.id !== "whereSel" && e.target.id !== "whereText")) return;
  if (e.target.id === "whereSel") {
    const input = $("#whereText");
    input.hidden = e.target.value !== "__new";
    if (!input.hidden) return input.focus();
  }
  const v = (e.target.id === "whereSel" ? e.target.value : e.target.value).trim();
  if (e.target.id === "whereText" && !v) return;
  save("movie", "mine", id, { where: v || deleteField() }).then(() => toast(v ? `Saved: ${v}` : "Place removed"));
});

// ---------- Viewings ----------
// Every viewing has its own date, rating, place, note and comment. The latest one's are kept on the movie itself
// (myRating, where, note, review), which cards, statistics and search use. Earlier ones are in vinfo, by date.
const VFIELDS = [["r", "myRating"], ["where", "where"], ["note", "note"], ["review", "review"], ["w", "together"]];
const viewDates = (m) => (m.views?.length ? [...m.views] : m.seenAt ? [new Date(m.seenAt).toLocaleDateString("sv-SE")] : []).sort();
function viewingsOf(m) {
  const dates = viewDates(m);
  return dates.map((date, i) => i === dates.length - 1
    ? { date, ...Object.fromEntries(VFIELDS.map(([k, f]) => [k, m[f] || ""])) }
    : { date, r: "", where: "", note: "", review: "", w: "", ...(m.vinfo?.[date] || {}) });
}
// The fields for a list of viewings; empty ones are left out (viewingsPatch removes them from the movie)
function viewingsFields(vs) {
  vs = [...vs].sort((a, b) => a.date.localeCompare(b.date));
  const last = vs[vs.length - 1];
  const out = { views: vs.map((v) => v.date), seenAt: new Date(last.date + "T12:00:00").getTime() };
  for (const [k, f] of VFIELDS) if (last[k]) out[f] = last[k];
  const info = {};
  for (const v of vs.slice(0, -1)) {
    const o = Object.fromEntries(VFIELDS.map(([k]) => [k, v[k]]).filter(([, x]) => x));
    if (Object.keys(o).length) info[v.date] = o;
  }
  if (Object.keys(info).length) out.vinfo = info;
  return out;
}
function viewingsPatch(vs) {
  const out = viewingsFields(vs);
  for (const f of [...VFIELDS.map(([, f]) => f), "vinfo"]) if (!(f in out)) out[f] = deleteField();
  return out;
}
function viewingsHtml(m) {
  const vs = viewingsOf(m);
  return `<ul class="views">${vs.map((v, i) => [v, i]).reverse().map(([v, i]) => `<li><button data-action="vEdit" data-i="${i}">
    <span class="vhead"><b>${fmtSeen(new Date(v.date + "T12:00:00").getTime())}</b>${v.r ? `<span class="vstars">${starText(v.r)}</span>` : ""}${v.where ? `<span class="muted">${esc(v.where)}</span>` : ""}${v.note ? `<span class="muted">${esc(v.note)}</span>` : ""}${v.w ? `<span class="muted">with ${esc(otherNames() || "someone")}</span>` : ""}</span>
    ${v.review ? `<span class="vrev">${esc(v.review)}</span>` : ""}</button></li>`).join("")}</ul>`;
}

// The viewing window: add a viewing (Mark as seen, Seen it again) or change one. It lives outside the page,
// so nothing you write is lost when the page redraws. Nothing is saved until you press Add or Save.
let vdlg = null; // { id, i (null = new), r }
function placesUsed() {
  return [...new Set(list("movie", "mine").flatMap((m) => [m.where, ...Object.values(m.vinfo || {}).map((x) => x.where)]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
}
function vStarsHtml(r) {
  return [1, 2, 3, 4, 5].map((n) => `<button type="button" class="star ${r >= n ? "full" : r >= n - 0.5 ? "half" : ""}" data-vd="star" data-n="${n}" aria-label="${n} stars">★</button>`).join("");
}
function openViewing(id, i = null) {
  const m = get("movie", "mine", id);
  if (!m) return;
  const seen = m.status === "seen", v = i == null ? { date: "", r: 0, where: "", note: "", review: "", w: "" } : viewingsOf(m)[i];
  vdlg = { id, i, r: v.r || 0, w: !!v.w };
  const places = placesUsed();
  let el = $("#vdlg");
  if (!el) { el = document.createElement("div"); el.id = "vdlg"; el.className = "vdlg"; document.body.append(el); }
  el.innerHTML = `<form class="vbox" id="vform" autocomplete="off">
    <h3>${esc(m.title)}</h3>
    <label class="field-label" for="vDate">Date</label>
    <div class="vdate"><input id="vDate" inputmode="numeric" placeholder="YYYY-MM-DD" required value="${esc(v.date)}">
      <button type="button" class="vcal" data-vd="cal" aria-label="Calendar">${icon("calendar", 20)}<input type="date" id="vPick" tabindex="-1" aria-hidden="true" max="${todayISO()}"></button></div>
    ${otherNames() ? `<button type="button" class="chip vwith ${vdlg.w ? "on" : ""}" data-vd="with" aria-pressed="${vdlg.w}">${icon("users", 14)} With ${esc(otherNames())}</button>` : ""}
    <label class="field-label">Rating</label>
    <div class="rate" id="vStars">${vStarsHtml(vdlg.r)}</div>
    <label class="field-label" for="vWhere">Where did you watch it?</label>
    <select id="vWhere" class="field"><option value="">Not set</option>${places.map((w) => `<option ${w === v.where ? "selected" : ""}>${esc(w)}</option>`).join("")}${v.where && !places.includes(v.where) ? `<option selected>${esc(v.where)}</option>` : ""}<option value="__new">New place…</option></select>
    <input id="vWhereNew" hidden placeholder="Name of the new place">
    <label class="field-label" for="vNote">Note</label>
    <input id="vNote" value="${esc(v.note)}" placeholder="Note">
    ${v.note ? "" : `<button type="button" class="chip small" data-vd="gff">Use ${esc(nextGffNote())}</button>`}
    <label class="field-label" for="vReview">Comment</label>
    <textarea id="vReview" rows="${v.review ? Math.min(10, 3 + Math.floor(v.review.length / 60)) : 3}" placeholder="Write a comment…">${esc(v.review)}</textarea>
    <div class="vbtns"><button class="btn primary" type="submit">${i == null ? "Add" : "Save"}</button><button class="btn" type="button" data-vd="close">Cancel</button>
    ${i != null && seen && viewDates(m).length > 1 ? `<button class="btn vrm" type="button" data-vd="remove">Remove</button>` : ""}</div>
  </form>`;
  el.hidden = false;
}
// Our stuff follows: seen together on the latest viewing you saw together. Untick the last one and it goes back,
// but only when it was a viewing here that marked it (not when it was marked from Our stuff).
async function oursFollowsViewings(id, before, vs) {
  const m = get("movie", "mine", id), ours = get("movie", "ours", id), uid = state.user.uid;
  const tw = vs.filter((v) => v.w).map((v) => v.date).sort();
  try {
    if (tw.length) {
      const when = new Date(tw[tw.length - 1] + "T12:00:00").getTime();
      if (ours) { if (ours.status !== "seen" || ours.seenAt !== when) await updateDoc(ref("movie", "ours", id), { status: "seen", seenAt: when, [`addedFor.${uid}`]: true, stars: deleteField() }); }
      else await setDoc(ref("movie", "ours", id), { ...baseData(m), status: "seen", seenAt: when, interest: {}, suggestedBy: uid, suggestedAt: Date.now(), addedFor: { [uid]: true } });
    } else if (before.some((v) => v.w) && ours?.status === "seen") {
      await updateDoc(ref("movie", "ours", id), { status: "want", seenAt: deleteField() });
    }
  } catch (err) { toast("Could not save: " + err.message); }
}
// 2026-12-19, 20261219 or 2026 12 19 → 2026-12-19 (null if it is not a real date)
const fDateIn = (t) => {
  const x = (t || "").trim().match(/^(\d{4})\D?(\d{1,2})\D?(\d{1,2})$/);
  if (!x) return null;
  const d = `${x[1]}-${x[2].padStart(2, "0")}-${x[3].padStart(2, "0")}`;
  return new Date(d + "T12:00:00").toLocaleDateString("sv-SE") === d ? d : null;
};
function closeViewing() { vdlg = null; const el = $("#vdlg"); if (el) { el.hidden = true; el.innerHTML = ""; } }
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-vd]");
  if (!t || !vdlg) return;
  const a = t.dataset.vd;
  if (a === "close") return closeViewing();
  if (a === "cal") {
    // The browser's calendar, but the date is always shown as YYYY-MM-DD
    const pick = $("#vPick"), d = fDateIn($("#vDate").value);
    pick.value = d || "";
    try { pick.showPicker(); } catch { pick.focus(); pick.click(); }
    return;
  }
  if (a === "star") { const n = Number(t.dataset.n), r = vdlg.r; vdlg.r = r === n ? n - 0.5 : r === n - 0.5 ? 0 : n; $("#vStars").innerHTML = vStarsHtml(vdlg.r); return; }
  if (a === "gff") { $("#vNote").value = nextGffNote(); t.remove(); return; }
  if (a === "with") { vdlg.w = !vdlg.w; t.classList.toggle("on", vdlg.w); t.setAttribute("aria-pressed", vdlg.w); return; }
  if (a === "remove") {
    const m = get("movie", "mine", vdlg.id), vs = viewingsOf(m);
    if (!confirm(`Remove the viewing ${fmtSeen(new Date(vs[vdlg.i].date + "T12:00:00").getTime())}?`)) return;
    const id = vdlg.id, before = viewingsOf(m);
    vs.splice(vdlg.i, 1);
    save("movie", "mine", id, viewingsPatch(vs)).then(() => { toast("Viewing removed"); oursFollowsViewings(id, before, vs); });
    closeViewing();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "vPick") { if (e.target.value) $("#vDate").value = e.target.value; return; }
  if (e.target.id !== "vWhere") return;
  const n = $("#vWhereNew"); n.hidden = e.target.value !== "__new"; if (!n.hidden) n.focus();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && vdlg) { e.stopPropagation(); closeViewing(); } }, true);
document.addEventListener("submit", (e) => {
  if (e.target.id !== "vform" || !vdlg) return;
  e.preventDefault();
  const m = get("movie", "mine", vdlg.id), date = fDateIn($("#vDate").value);
  if (!date || date > todayISO()) return toast("Write the date as YYYY-MM-DD, today or earlier");
  const sel = $("#vWhere").value, where = (sel === "__new" ? $("#vWhereNew").value : sel).trim();
  const v = { date, r: vdlg.r || "", where, note: $("#vNote").value.trim(), review: $("#vReview").value.trim(), w: vdlg.w || "" };
  const seen = m.status === "seen", vs = seen ? viewingsOf(m) : [];
  if (vs.some((x, i) => x.date === date && i !== vdlg.i)) return toast("You already have a viewing that day");
  const isNew = vdlg.i == null;
  if (isNew) vs.push(v); else vs[vdlg.i] = v;
  const patch = viewingsPatch(vs);
  if (!seen) patch.status = "seen";
  if (isNew) patch.rewatch = deleteField();
  const id = vdlg.id, before = seen ? viewingsOf(m) : [];
  save("movie", "mine", id, patch).then(() => { toast(!seen ? "Marked as seen" : isNew ? `Seen ${vs.length} times` : "Saved"); oursFollowsViewings(id, before, vs); });
  closeViewing();
});

function renderSheet() {
  const el = $("#sheet");
  if (!state.open) return;
  // Do not redraw while you are typing a comment (the text would be lost)
  if (["reviewText", "whereText", "whereSel", "seenDate", "noteText", "wrongQ"].includes(document.activeElement?.id)) return;
  const { kind, id } = state.open;
  const mine = get(kind, "mine", id), ours = get(kind, "ours", id);
  const scope = activeScope(kind, id);
  const x = mine && scope === "mine" ? mine : ours || mine || (String(state.preview?.tmdbId) === id ? state.preview : null);
  if (!x) {
    el.innerHTML = `<div class="sheet-inner"><div class="hero"><button class="close" data-action="close" aria-label="Close">←</button></div><div class="splash small"><div class="spinner"></div></div></div>`;
    return;
  }
  const scrollTop = el.scrollTop;
  const others = otherNames();
  const uid = state.user.uid;

  // Header
  const statusText = { Ended: "Ended", Canceled: "Cancelled", "Returning Series": "Returning", "In Production": "In production" }[x.tmdbStatus] || "";
  const nSeasons = seasonsOf(x).length;
  const meta = kind === "movie"
    ? [yearShown(mine || x), x.runtime && fmtDuration(x.runtime), ratingText(x)]
    : [x.year, statusText, nSeasons ? `${nSeasons} season${nSeasons === 1 ? "" : "s"}` : "", ratingText(x)];

  // My stuff
  let myBlock;
  if (!mine) {
    myBlock = `<button class="btn primary wide" data-action="add" data-kind="${kind}" data-id="${id}">＋ Add to my watchlist</button>`;
  } else if (kind === "tv") {
    myBlock = scope === "mine" || !oursActive(kind, id)
      ? `<div class="block-label">My stuff</div><div class="seg">${STATUS_BTNS.tv.map(([k, l]) => `<button class="${mine.status === k ? "on" : ""}" data-action="status" data-scope="mine" data-s="${k}">${l}</button>`).join("")}</div>${mine.status === "want" ? myInterestRow(kind, mine) : ""}`
      : `<p class="muted small">You watch this together, so episodes are shared below.</p>`;
  } else if (mine.status !== "seen") {
    myBlock = `${myInterestRow(kind, mine)}<button class="btn primary wide" data-action="vAdd">✓ Mark as seen</button>`;
  } else {
    const together = ours?.status === "seen" && !viewingsOf(mine).some((v) => v.w);
    myBlock = `
      <section>
        <h3>${mine.seenAt ? `${viewDates(mine).length > 1 ? "You last saw it" : "You saw it"} ${fmtSeen(mine.seenAt)}` : "You have seen it"} <button class="btn link small" data-action="unseen">Not seen</button></h3>
        ${mine.runtime && mine.runtime <= SHORT_MAX ? `<button class="btn link small" data-action="shortMove" data-id="${mine.tmdbId}">This is a short: move to Shorts</button>` : ""}
        ${viewingsHtml(mine)}
        <button class="btn link small" data-action="vAdd">＋ Seen it again</button>
        ${mine.rewatch
          ? `<p class="small">On your watchlist to watch again. <button class="btn link small" data-action="rewatch" data-v="0">Remove</button></p>`
          : `<button class="btn link small" data-action="rewatch" data-v="1">＋ Put it on my watchlist again</button>`}
        ${together ? `<p class="small">Watched together with ${esc(others || "someone")}. <button class="btn link small" data-action="togetherUnseen">Undo</button></p>` : ""}
      </section>`;
  }

  // Our stuff
  let ourBlock;
  if (!ours) {
    ourBlock = `
      <section>
        <h3>Watch together?</h3>
        ${othersWith(kind, id).length ? `<p class="small">${icon("bulb", 16)} <b>${esc(othersWith(kind, id).join(" & "))}</b> also has this on their watchlist.</p>` : ""}
        <button class="btn wide" data-action="suggest">${icon("users", 18)} Suggest to ${esc(others || "watch together")}</button>
        ${kind === "tv" ? `<button class="btn wide" data-action="watchingTogether">${icon("play", 18)} We're already watching this together</button>` : ""}
        <p class="muted small">Only this ${K[kind].noun} is shared. The rest of your lists stay private.</p>
      </section>`;
  } else {
    const by = ours.suggestedBy || ours.addedBy;
    ourBlock = `
      <section>
        <h3>Our stuff ${by ? `<span class="muted small">${ours.suggestedBy ? "Suggested" : "Added"} by ${esc(state.users[by]?.name || "?")}</span>` : ""}</h3>
        ${ours.status === "want" ? `
          ${members().map((m) => {
            const v = ours.interest?.[m.uid];
            const me = m.uid === uid;
            return `<div class="vote-row">
              <span class="who">${esc(m.name)}${me ? " (you)" : ""}</span>
              <div class="vote-btns">${INTEREST.map((i) => `<button class="${v === i.v ? "on" : ""}" ${me ? `data-action="vote" data-v="${i.v}"` : "disabled"} title="${i.label}" aria-label="${i.label}">${thumbs(i.v)}<small>${i.label}</small></button>`).join("")}</div>
            </div>`;
          }).join("")}
          ${isOurs(ours) ? `<p class="pill good">Watch together · ${thumbsTotal(ours)} thumbs up</p>` : ""}
          ${canStar(ours) ? `<button class="btn wide ${ours.stars?.[uid] ? "primary" : ""}" data-action="star">${icon("star", 18)} ${ours.stars?.[uid] ? "In your Up next (tap to remove)" : "Put in Up next"}</button>` : ""}
          ${isMaybeLater(ours) ? `<p class="pill later">Maybe later · you both gave it a thumb up</p>` : ""}` : ""}
        ${kind === "tv"
          ? `<div class="seg">${STATUS_BTNS.tv.map(([k, l]) => `<button class="${ours.status === k ? "on" : ""}" data-action="status" data-scope="ours" data-s="${k}">${l}</button>`).join("")}</div>`
          : ours.status === "seen"
            ? `<p>Watched together ${fmtSeen(ours.seenAt)} <button class="btn link small" data-action="togetherUnseen">Undo</button></p>`
            : `<button class="btn wide" data-action="togetherSeen">✓ We watched it together</button>`}
        <button class="btn link small red" data-action="unshare">Remove from Our stuff</button>
      </section>`;
  }

  // About
  const links = [
    x.trailer && [`https://www.youtube.com/watch?v=${encodeURIComponent(x.trailer)}`, "▶ Trailer"],
    [`https://www.themoviedb.org/${K[kind].path}/${x.tmdbId}`, "TMDB"],
    x.imdbId && [`https://www.imdb.com/title/${encodeURIComponent(x.imdbId)}/`, "IMDb"],
    kind === "movie" && [`https://letterboxd.com/tmdb/${x.tmdbId}/`, "Letterboxd"],
  ].filter(Boolean);
  const facts = [
    x.directors?.length && `<div><span class="muted">Directed by</span> ${esc(x.directors.join(", "))}</div>`,
    x.creators?.length && `<div><span class="muted">Created by</span> ${esc(x.creators.join(", "))}</div>`,
    x.networks?.length && `<div><span class="muted">Network</span> ${esc(x.networks.join(", "))}</div>`,
    (x.originalTitle || x.originalName) && `<div><span class="muted">Original title</span> ${esc(x.originalTitle || x.originalName)}</div>`,
    x.originalLanguage && `<div><span class="muted">Language</span> ${esc(languageName(x.originalLanguage))}</div>`,
    kind === "movie" && x.country && `<div><span class="muted">Country</span> ${esc(countryName(x.country))}</div>`,
    kind === "tv" && totalText(x) && `<div><span class="muted">Length</span> ${lengthLine(x)}${x.nextAir ? " so far" : ""}</div>`,
    kind === "movie" && (x.firstShown || x.releaseDate) && `<div><span class="muted">First shown</span> ${fmtDate(x.firstShown || x.releaseDate)}</div>`,
    mine?.where && mine.status !== "seen" && `<div><span class="muted">Watched at</span> ${esc(mine.where)}</div>`,
    mine?.note && mine.status !== "seen" && `<div><span class="muted">Note</span> ${esc(mine.note)}</div>`,
  ].filter(Boolean).join("");

  // Episodes (series): on the copy you are watching, together or alone
  let episodes = "";
  if (kind === "tv" && scope && seasonsOf(x).length) {
    const show = get(kind, scope, id);
    const n = nextEp(show);
    const { total, seen } = episodeCounts(show);
    const season = seasonsOf(show).find((s) => s.n === state.sheetSeason) || seasonsOf(show)[0];
    episodes = `
      <section>
        <h3>Episodes ${scope === "ours" && others ? `<span class="pill good">Together</span>` : ""} <span class="muted small">${seen} of ${total} watched</span></h3>
        ${seen < total ? `<p class="left">${timeLeft(show)}</p>` : ""}
        <div class="bar big"><span style="width:${total ? Math.round((seen / total) * 100) : 0}%"></span></div>
        ${n ? `<div class="next-row"><div><span class="muted small">Next episode</span><b>${epLabel(n)}</b></div><button class="btn primary" data-action="advance" data-kind="tv" data-scope="${scope}" data-id="${id}">✓ Mark as watched</button></div>`
            : `<p class="muted">${show.nextAir ? `Next episode (${epLabel(show.nextAir)}) airs ${fmtDate(show.nextAir.date)}.` : seen && seen === total ? "You have watched every episode so far." : ""}</p>`}
        <div class="chips">${seasonsOf(show).map((s) => `<button class="chip ${s.n === season?.n ? "on" : ""}" data-action="season" data-n="${s.n}">S${s.n}${isWatched(show, s.n, s.eps) ? " ✓" : ""}</button>`).join("")}</div>
        ${season ? `<div class="eps">${Array.from({ length: season.eps }, (_, i) => i + 1).map((e) => {
          const w = isWatched(show, season.n, e);
          // A watched episode can always be tapped (to unmark it), even if TMDB says it has not aired.
          const tappable = w || isAired(show, season.n, e);
          return `<button class="ep ${w ? "seen" : ""}" ${tappable ? `data-action="setEp" data-scope="${scope}" data-s="${season.n}" data-e="${e}"` : "disabled"}>${e}</button>`;
        }).join("")}</div>
        <p class="muted small">Tap an episode to mark it and everything before it as watched. Tap a watched episode to unmark it and everything after it.</p>` : ""}
        ${show.progress?.s ? `<button class="btn link small" data-action="resetEp" data-scope="${scope}">Reset episodes</button>` : ""}
      </section>`;
  }

  el.innerHTML = `
    <div class="sheet-inner">
      <div class="hero" style="${x.backdrop ? `background-image:url('${img(x.backdrop, "w780")}')` : ""}">
        <button class="close" data-action="close" aria-label="Close">←</button>
      </div>
      <div class="sheet-body">
        <div class="title-row">
          ${x.poster ? `<img class="poster-lg" src="${img(x.poster, "w185")}" alt="">` : ""}
          <div>
            <h2>${esc(titleOf(x))}</h2>
            <div class="muted small">${esc(meta.filter(Boolean).join(" · "))}</div>
            <div class="muted small">${esc(x.genres?.join(", ") || "")}</div>
          </div>
        </div>
        ${myBlock}
        ${kind === "movie" ? planSheetHtml(id) : ""}
        ${x.overview ? `<p class="overview">${esc(x.overview)}</p>` : `<p class="muted">No description available.</p>`}
        ${facts ? `<div class="facts small">${facts}</div>` : ""}
        <div class="links">${links.map(([href, label]) => `<a class="linkbtn" href="${esc(href)}" target="_blank" rel="noopener">${label} ↗</a>`).join("")}</div>
        ${kind === "movie" && mine ? wrongMovieHtml(mine) : ""}
        ${kind === "tv" && x.nextAir ? `<p class="muted small">Next episode (${epLabel(x.nextAir)}) airs ${fmtDate(x.nextAir.date)}.</p>` : ""}
        ${providersSection(x, scope === "ours" ? ourServices() : myServices(), scope === "ours" ? "Where can we watch it?" : "Where can I watch it?")}
        ${mine ? labelsSection(kind, mine) : ""}
        ${episodes}
        ${ourBlock}
        ${castSection(x, K[kind].path)}
        ${mine ? `<button class="btn danger wide" data-action="delete">Remove from my list</button>` : ""}
        <div class="danger-zone">
          <button class="btn link small" data-action="refresh">↻ Refresh info</button>
        </div>
      </div>
    </div>`;
  el.scrollTop = scrollTop;
}
function ourServices() {
  const st = sharedSettings();
  const ids = new Set([...st.services, ...st.foreign.map((f) => f.id)]);
  return ids.size ? ids : null;
}
function splitProviders(show, mine = ourServices()) {
  const all = show.providers?.stream || [];
  if (!mine) return { ours: all, others: [] };
  return { ours: all.filter((p) => mine.has(p.id)), others: all.filter((p) => !mine.has(p.id)) };
}

// Where to watch, on a card: only the services you have picked. Other services are left out on purpose.
function providerLogos(show, max = 3, services = ourServices()) {
  if (!show.providers) return "";
  const { ours } = splitProviders(show, services);
  if (ours.length) {
    return `<div class="logos">${ours.slice(0, max).map((x) => x.logo
      ? `<img src="${img(x.logo, "w92")}" alt="${esc(x.name)}" title="${esc(x.name)}">`
      : `<span class="more">${esc(x.name)}</span>`).join("")}${ours.length > max ? `<span class="more">+${ours.length - max}</span>` : ""}</div>`;
  }
  return services ? `<div class="muted small">Not on your services</div>` : "";
}

function providersSection(show, services = ourServices(), title = "Where can we watch it?") {
  const prov = show.providers || {};
  const { ours } = splitProviders(show, services);
  return `
        <section>
          <h3>${title}</h3>
          ${ours.length
            ? `<div class="providers">${ours.map((p) => {
                // Opens the page that lists where to watch, for the right country. Tap the service there
                // and you land on the movie or series on that service.
                const href = p.link || (/\([A-Z]{2}\)$/.test(p.name) ? null : prov.link);
                const inner = `${p.logo ? `<img src="${img(p.logo, "w92")}" alt="">` : ""}<span>${esc(p.name)}</span>${href ? `<span class="go">↗</span>` : ""}`;
                return href ? `<a class="prov" href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="prov">${inner}</div>`;
              }).join("")}</div>`
            : `<p class="muted">${services ? "Not on any of your services right now." : "Not included in any streaming service right now."}</p>`}
          ${prov.link ? `<a class="small" href="${esc(prov.link)}" target="_blank" rel="noopener">See all options ↗</a>` : ""}
          <p class="attribution">Streaming info from JustWatch · updated ${fmtDate(show.fetchedAt)}</p>
        </section>`;
}

function castSection(show, kind = "tv") {
  if (!show.cast?.length) return "";
  return `
        <section>
          <h3>Cast <a class="small" href="https://www.themoviedb.org/${kind}/${show.tmdbId}/cast" target="_blank" rel="noopener">Full cast ↗</a></h3>
          <div class="cast">${show.cast.map((c) => `
            <a class="person" href="https://www.themoviedb.org/person/${c.id}" target="_blank" rel="noopener">
              <div class="face">${c.profile ? `<img loading="lazy" src="${img(c.profile, "w185")}" alt="">` : esc(c.name.slice(0, 1))}</div>
              <b>${esc(c.name)}</b>
              <span class="muted">${esc(c.character)}</span>
            </a>`).join("")}</div>
        </section>`;
}

// Details for a search result that is not in the list yet.
// ---------- Settings ----------
let settingsOpen = false;
let allServices = null; // every streaming service in the region, from TMDB
let svcQuery = "";
let svcRegion = CONFIG.region; // which country's services the settings list shows
const REGIONS = [["SE", "Sweden"], ["US", "USA"], ["GB", "UK"], ["CA", "Canada"], ["AU", "Australia"]];
const regionServices = {}; // region -> list of services, from TMDB

function openSettings() {
  settingsOpen = true;
  history.pushState({ settings: true }, "");
  $("#settings").hidden = false;
  document.body.classList.add("noscroll");
  renderSettings();
  loadRegionServices(svcRegion);
}
// Services for series and for movies differ a little (e.g. film-only services), so combine both lists.
function loadRegionServices(region) {
  if (regionServices[region]) return;
  regionServices[region] = "loading";
  Promise.all(["tv", "movie"].map((k) => tmdb(`/watch/providers/${k}`, { watch_region: region })))
    .then((lists) => {
      const seen = new Set();
      regionServices[region] = lists.flatMap((d) => d.results || [])
        .sort((a, b) => (a.display_priorities?.[region] ?? a.display_priority) - (b.display_priorities?.[region] ?? b.display_priority))
        .filter((p) => !seen.has(p.provider_id) && seen.add(p.provider_id))
        .map((p) => ({ id: p.provider_id, name: p.provider_name, logo: p.logo_path }));
      if (region === CONFIG.region) allServices = regionServices[region];
      renderSettings();
    })
    .catch((err) => { delete regionServices[region]; toast("Could not load services: " + err.message); });
}

function closeSettings() {
  settingsOpen = false;
  $("#settings").hidden = true;
  $("#settings").innerHTML = "";
  svcQuery = "";
  svcRegion = CONFIG.region;
  if (!state.open) document.body.classList.remove("noscroll");
}

function renderSettings() {
  if (!settingsOpen) return;
  const el = $("#settings");
  if (!$("#svcFilter")) {
    el.innerHTML = `
      <div class="sheet-inner">
        <header class="settings-top">
          <button class="close static" data-action="close" aria-label="Close">←</button>
          <h2>Settings</h2>
        </header>
        <div class="sheet-body flat">
          <section id="acct"></section>
          <details class="fold"><summary><h3>Labels</h3></summary><section id="labelsBox"></section></details>
          <section>
            <h3>Backup</h3>
            <p class="muted small">Saves everything you have in the app as a file: your own lists (series and movies, with ratings, comments, dates and labels) and what you share. Keep it somewhere safe. Claude can restore from it.</p>
            <button class="btn wide" data-action="backup">Download backup</button>
          </section>
          <section id="importBox"></section>
          <section id="exportBox"></section>
          <details class="fold"><summary><h3>Streaming services</h3></summary><section>
            <p class="muted small">Pick the services you have. The same for both of you. Only these services are shown, and Help me pick only suggests things on them. Pick none to show all.</p>
            <div id="svcOthers"></div>
            <input id="svcFilter" type="search" placeholder="Find a service…" autocomplete="off">
            <div id="svcList"></div>
          </section></details>
        </div>
      </div>`;
    $("#svcFilter").oninput = (e) => { svcQuery = e.target.value; renderSettings(); };
    renderImport();
    renderExport();
  }
  const shared = sharedSettings();
  const mine = new Set(shared.services);
  const others = members().filter((m) => m.uid !== state.user.uid);
  $("#acct").innerHTML = `
    <h3>Account</h3>
    <p>Signed in as <b>${esc(myName())}</b> <span class="muted">(${esc(state.user.email)})</span></p>
    <p class="muted small">Our stuff is shared by ${esc(members().map((m) => m.name).join(" & "))} · App version ${APP_VERSION}</p>
    <button class="btn danger wide" data-action="logout">Sign out</button>`;
  const tags = allTags();
  $("#labelsBox").innerHTML = `
    ${tags.length ? `<div class="svc-list">${tags.map(([tg, n]) => `
      <div class="label-row"><span>${esc(tg)} <span class="muted small">${n}</span></span>
        <span><button class="btn link small" data-action="renameTag" data-k="${esc(tg)}">Rename</button><button class="btn link small red" data-action="deleteTag" data-k="${esc(tg)}">Remove</button></span></div>`).join("")}</div>`
      : `<p class="muted small">No labels yet. Add them on a series or movie in My stuff.</p>`}`;
  // The services are one setting for both of you. A service someone picks is added for both.
  $("#svcOthers").innerHTML = "";
  const myForeign = shared.foreign;
  const isOn = (p, r) => (r === CONFIG.region ? mine.has(p.id) : myForeign.some((f) => f.r === r && f.id === p.id));
  const serviceBtn = (p, r) => `
    <button class="svc ${isOn(p, r) ? "on" : ""}" data-action="toggleService" data-pid="${p.id}" data-r="${r}">
      ${p.logo ? `<img src="${img(p.logo, "w92")}" alt="">` : `<span class="nologo"></span>`}
      <span>${esc(p.name)}${r !== CONFIG.region ? ` (${r})` : ""}</span>
      <span class="check">${isOn(p, r) ? "✓" : ""}</span>
    </button>`;
  // Everything you have picked, from all countries
  const pickedAll = [
    ...(allServices || []).filter((p) => mine.has(p.id)).map((p) => serviceBtn(p, CONFIG.region)),
    ...myForeign.map((f) => serviceBtn({ id: f.id, name: f.name, logo: f.logo }, f.r)),
  ];
  const regionList = regionServices[svcRegion];
  const q = svcQuery.trim().toLowerCase();
  const list = Array.isArray(regionList) ? regionList.filter((p) => !isOn(p, svcRegion) && (!q || p.name.toLowerCase().includes(q))) : [];
  const regionName = REGIONS.find(([k]) => k === svcRegion)?.[1] || svcRegion;
  $("#svcList").innerHTML = `
    ${pickedAll.length ? `<h4 class="muted small">Your services (${pickedAll.length})</h4><div class="svc-list">${pickedAll.join("")}</div>` : ""}
    <h4 class="muted small">Services in</h4>
    <div class="chips">${REGIONS.map(([k, l]) => `<button class="chip ${svcRegion === k ? "on" : ""}" data-action="svcRegion" data-r="${k}">${l}</button>`).join("")}</div>
    ${svcRegion !== CONFIG.region ? `<p class="muted small">Pick a service here if you can use it from Sweden, for example through a library card. Movies and series then show it when it has them in ${esc(regionName)}.</p>` : ""}
    ${!Array.isArray(regionList) ? `<div class="splash small"><div class="spinner"></div></div>`
      : list.length ? `<div class="svc-list">${list.map((p) => serviceBtn(p, svcRegion)).join("")}</div>`
      : `<p class="muted">${q ? `No service matches “${esc(svcQuery)}”.` : "No more services here."}</p>`}`;
}

// ---------- Movie import ----------
// Imports a file Claude made from your Letterboxd export and spreadsheet. It works in two steps:
// 1. Check: every title is looked up on TMDB. Only an exact title match counts as certain.
//    The result is a plan you can look through: corrections, uncertain matches, not found.
// 2. Apply: the plan is saved. Things you changed in the app are kept; the file only adds.
const imp = { items: null, details: null, phase: "idle", done: 0, total: 0, plan: null, keep: {}, notFound: [], failed: [], applied: 0 };
const importKey = (t, y) => `${t.toLowerCase().replace(/[^a-z0-9]/g, "")}|${y || ""}`;
const yearOf = (r) => Number((r.release_date || "").slice(0, 4)) || null;
const normTitle = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const sameTitle = (r, title) => { const n = normTitle(title); return !!n && (normTitle(r.title) === n || normTitle(r.original_title) === n); };
const nearYear = (r, y, d) => !y || (yearOf(r) && Math.abs(yearOf(r) - y) <= d);

// Looks a title up. "strict" is a result with exactly the same title (and about the same year).
// "loose" is what the first version of the import picked (the first search result), used to find
// movies that were matched wrongly before.
async function matchMovie(title, year, id, item = {}) {
  // A line with an exact TMDB id (checked by Claude) needs no search at all, so no data is used.
  if (id) {
    const hit = { id: Number(id), title, lite: true };
    return { strict: hit, loose: item.wasId ? { id: Number(item.wasId), title: item.wasTitle || "?" } : hit };
  }
  const clean = title.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const y = Number(year) || null;
  let loose = null, strict = null;
  const look = (results, d) => strict || (strict = results.find((r) => sameTitle(r, clean) && nearYear(r, y, d)) || null);
  if (y) {
    const d = await tmdb("/search/movie", { query: clean, primary_release_year: y, include_adult: "false" });
    loose = d.results?.[0] || null;
    look(d.results || [], 0);
  }
  if (!strict) {
    const d = await tmdb("/search/movie", { query: clean, include_adult: "false" });
    const res = d.results || [];
    if (!loose) loose = y ? res.find((r) => nearYear(r, y, 1)) || null : res[0] || null;
    look(res, 1);
    if (!strict && y) {
      const d2 = await tmdb("/search/movie", { query: clean, year: y, include_adult: "false" });
      look(d2.results || [], 1);
    }
    if (!strict) look(res, 2);
  }
  return { strict, loose };
}

function renderImport() {
  const box = $("#importBox");
  if (!box) return;
  const pct = imp.total ? Math.round((imp.done / imp.total) * 100) : 0;
  const li = (x) => `<li>${esc(x.t)} (${esc(x.y || "?")})</li>`;
  let body;
  if (imp.phase === "checking" || imp.phase === "applying") {
    body = `
      <p>${imp.phase === "checking" ? "Checking every title on TMDB… nothing is saved yet." : "Saving…"} Keep the app open.</p>
      <div class="bar big"><span style="width:${pct}%"></span></div>
      <p class="muted small">${imp.done} of ${imp.total}</p>`;
  } else if (imp.phase === "planned") {
    const p = imp.plan;
    body = `
      <p><b>Check finished.</b> Nothing has been saved yet. Look through the lists, then tap <b>Save</b>.</p>
      <ul class="small plan">
        <li>${p.ok.length} movies matched exactly</li>
        <li>${p.newCount} will be added, ${p.ok.length + p.moved.length + p.uncertain.length - p.newCount} are already in your lists (only new info is added: reviews, labels and so on)</li>
      </ul>
      ${p.moved.length ? `
        <details open><summary class="small"><b>Corrections (${p.moved.length})</b>: matched to the wrong movie before</summary>
          <ul class="small">${p.moved.map((m) => `<li>${esc(m.item.t)} (${esc(m.item.y || "?")}): was <a href="https://www.themoviedb.org/movie/${m.loose.id}" target="_blank" rel="noopener"><i>${esc(m.loose.title)}</i></a>, now <a href="https://www.themoviedb.org/movie/${m.strict.id}" target="_blank" rel="noopener"><b>${esc(m.strict.title)}</b></a></li>`).join("")}</ul>
        </details>` : ""}
      ${p.uncertain.length ? `
        <details open><summary class="small"><b>Please check (${p.uncertain.length})</b>: no movie with exactly this title</summary>
          <p class="muted small">Untick the ones that are wrong. They are then left out, and a wrong movie from before is removed.</p>
          <div class="checklist">${p.uncertain.map((u, i) => `
            <label class="small"><input type="checkbox" data-keep="${i}" ${imp.keep[i] !== false ? "checked" : ""}>
              ${esc(u.item.t)} (${esc(u.item.y || "?")}) → <a href="https://www.themoviedb.org/movie/${u.loose.id}" target="_blank" rel="noopener">${esc(u.loose.title)}</a> <span class="muted">(TMDB ${yearOf(u.loose) || "?"})</span></label>`).join("")}</div>
        </details>` : ""}
      ${p.series.length ? `<details><summary class="small"><b>Series (${p.series.length})</b>: added to your own series</summary><ul class="small">${p.series.map(li).join("")}</ul></details>` : ""}
      ${imp.notFound.length ? `<details><summary class="small">Not found on TMDB (${imp.notFound.length})</summary><ul class="small">${imp.notFound.map(li).join("")}</ul></details>` : ""}
      ${imp.failed.length ? `<details><summary class="small">Could not be checked (${imp.failed.length})</summary><p class="muted small">TMDB did not answer. Run the check again later for these.</p><ul class="small">${imp.failed.map(li).join("")}</ul></details>` : ""}
      <button class="btn primary wide" data-action="importApply">Save</button>
      <button class="btn link small" data-action="importReset">Cancel</button>`;
  } else if (imp.phase === "applied") {
    body = `<p><b>Done.</b> ${imp.applied} movies updated or added.</p><button class="btn link small" data-action="importReset">Import another file</button>`;
  } else if (imp.fixes) {
    body = imp.fixes.length ? `<p>These <b>${imp.fixes.length}</b> movies were matched to the wrong title on TMDB. Your date, rating, place, note, comment and labels move to the right one. Untick any you want to keep as they are.</p>
      <ul class="fix-list">${imp.fixes.map((f, i) => `<li><label><input type="checkbox" data-fix="${i}" ${imp.fixKeep[i] ? "checked" : ""}> <span><b>${esc(f.title)}</b><br><span class="muted small">Now: ${esc(f.now)}</span><br><span class="small">Right: ${esc(f.right)}</span></span></label></li>`).join("")}</ul>
      <button class="btn primary wide" data-action="fixesApply">Fix ${imp.fixKeep.filter(Boolean).length} movie${imp.fixKeep.filter(Boolean).length === 1 ? "" : "s"}</button>
      <button class="btn link small" data-action="importReset">Cancel</button>`
      : `<p>Nothing to fix: none of the movies in the file are wrong in your list any more.</p><button class="btn link small" data-action="importReset">OK</button>`;
  } else if (imp.fixesDone != null) {
    body = `<p><b>Done.</b> ${imp.fixesDone} movies fixed.${imp.fixesFailed ? ` ${imp.fixesFailed} could not be fixed (TMDB did not answer), run the file again later.` : ""}</p><button class="btn link small" data-action="importReset">OK</button>`;
  } else if (imp.shorts) {
    body = `<p>The file has <b>${imp.shorts.length}</b> short films. They go to Shorts, not to your movies. Shorts you already have are filled in, not added twice.</p>
      <button class="btn primary wide" data-action="shortsImport">Save shorts</button>
      <button class="btn link small" data-action="importReset">Cancel</button>`;
  } else if (imp.shortsDone) {
    body = `<p><b>Done.</b> ${imp.shortsDone} shorts saved. You find them under Movies → Shorts.</p><button class="btn link small" data-action="importReset">Import another file</button>`;
  } else if (imp.details) {
    body = `
      <p>The file has details for <b>${imp.details.length}</b> movies: length, genres, country, directors and viewing dates. Nothing needs to be looked up.</p>
      <button class="btn primary wide" data-action="importDetails">Save details</button>
      <button class="btn link small" data-action="importReset">Cancel</button>`;
  } else if (imp.items) {
    const want = imp.items.filter((i) => i.s === "want").length;
    body = `
      <p>The file has <b>${want}</b> movies to watch and <b>${imp.items.length - want}</b> seen movies.</p>
      <button class="btn primary wide" data-action="importStart">Check the file</button>
      <p class="muted small">First every title is checked against TMDB (a few minutes, keep the app open). You then see what will change before anything is saved.</p>`;
  } else {
    body = `
      <p class="muted small">Choose an import file that Claude made from your Letterboxd export and spreadsheet.</p>
      <label class="btn wide filebtn">Choose file…<input id="importFile" type="file" accept=".json,application/json" hidden></label>`;
  }
  box.innerHTML = `<h3>Import movies and shorts</h3>${body}`;
  box.querySelectorAll("[data-keep]").forEach((cb) => (cb.onchange = () => { imp.keep[cb.dataset.keep] = cb.checked; }));
  box.querySelectorAll("[data-fix]").forEach((cb) => (cb.onchange = () => { imp.fixKeep[cb.dataset.fix] = cb.checked; const b = box.querySelector("[data-action=fixesApply]"); if (b) { const n = imp.fixKeep.filter(Boolean).length; b.textContent = `Fix ${n} movie${n === 1 ? "" : "s"}`; } }));
  const input = $("#importFile");
  if (input) input.onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (data.kind === "serielistan-movie-details") imp.details = data.items;
      else if (data.kind === "serielistan-shorts") imp.shorts = data.items;
      else if (data.kind === "serielistan-movie-fixes") { imp.fixes = data.items.filter((f) => get("movie", "mine", f.from)); imp.fixKeep = imp.fixes.map(() => true); }
      else if (data.kind !== "serielistan-movie-import") throw new Error("This is not an import file from Claude.");
      else imp.items = data.items;
    } catch (err) { toast("Could not read the file: " + err.message); }
    renderImport();
  };
}

async function runInParallel(items, fn, n = 3) {
  const queue = [...items];
  let last = 0;
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      await fn(item);
      imp.done++;
      if (Date.now() - last > 400) { last = Date.now(); renderImport(); }
    }
  };
  await Promise.all(Array.from({ length: n }, worker));
}

// Step 1: look everything up and make a plan
async function runImport() {
  if (!imp.items || imp.phase === "checking") return;
  Object.assign(imp, { phase: "checking", done: 0, total: imp.items.length, notFound: [], failed: [], keep: {} });
  renderImport();
  const ok = [], moved = [], uncertain = [];
  const series = imp.items.filter((i) => i.kind === "tv" && i.id);
  imp.done = series.length;
  await runInParallel(imp.items.filter((i) => i.kind !== "tv"), async (item) => {
    for (let attempt = 0; ; attempt++) {
      try {
        const { strict, loose } = await matchMovie(item.t, item.y, item.id, item);
        if (strict && (!loose || loose.id === strict.id)) ok.push({ item, strict, loose });
        else if (strict) moved.push({ item, strict, loose });
        else if (loose) uncertain.push({ item, loose });
        else imp.notFound.push(item);
        return;
      } catch (err) {
        if (attempt === 3) { imp.failed.push(item); return; }
        await new Promise((r) => setTimeout(r, [2000, 5000, 10000][attempt]));
      }
    }
  });
  const sortT = (a, b) => a.item.t.localeCompare(b.item.t);
  moved.sort(sortT); uncertain.sort(sortT);
  const targets = new Set([...ok, ...moved].map((m) => m.strict.id).concat(uncertain.map((u) => u.loose.id)));
  const newCount = [...targets].filter((id) => !get("movie", "mine", id)).length;
  imp.plan = { ok, moved, uncertain, newCount, series };
  imp.phase = "planned";
  renderImport();
}

// What the file says about a movie, from all the lines that point to it
function fromItems(items) {
  const seen = items.filter((i) => i.s === "seen");
  const day = (d) => (d ? new Date(d + "T12:00:00").getTime() : null);
  const pick = (k) => seen.map((i) => i[k]).find((v) => v != null) ?? items.map((i) => i[k]).find((v) => v != null) ?? null;
  return {
    status: seen.length ? "seen" : "want",
    seenAt: seen.map((i) => day(i.seen)).filter(Boolean).sort((a, b) => b - a)[0] || null,
    myRating: pick("r"),
    where: pick("where"),
    note: pick("note"),
    review: pick("rv"),
    tags: [...new Set(items.flatMap((i) => i.tags || []))].filter((t) => !REMOVED_TAGS.includes(t)),
    addedAt: items.map((i) => day(i.added)).filter(Boolean).sort((a, b) => a - b)[0] || Date.now(),
    importKey: importKey(items[0].t, items[0].y),
    lbYear: items.map((i) => i.y).find(Boolean) || null,
  };
}

// Step 2: save the plan
async function applyImport() {
  const p = imp.plan;
  if (!p || imp.phase !== "planned") return;
  imp.phase = "applying";
  // Which file lines point to which movie, after your choices
  const groups = new Map(); // tmdbId -> { hit, items[] }
  const add = (hit, item) => { const g = groups.get(hit.id) || { hit, items: [] }; g.items.push(item); groups.set(hit.id, g); };
  for (const m of [...p.ok, ...p.moved]) add(m.strict, m.item);
  p.uncertain.forEach((u, i) => { if (imp.keep[i] !== false) add(u.loose, u.item); });
  // Movies that a line was wrongly matched to before
  const wrong = new Set([...p.moved.map((m) => m.loose?.id), ...p.uncertain.filter((u, i) => imp.keep[i] === false).map((u) => u.loose.id)].filter(Boolean));

  const jobs = [...[...wrong].map((id) => ["repair", id]), ...[...groups.keys()].map((id) => ["merge", id]), ...p.series.map((i) => ["series", i])];
  imp.total = jobs.length; imp.done = 0; imp.applied = 0;
  renderImport();
  await runInParallel(jobs, async ([kind, id]) => {
    try {
      if (kind === "series") {
        // A series from the file: add it to your own series (seen ones as Finished)
        const item = id;
        const sid = item.id;
        const cur = get("tv", "mine", sid);
        const tags = [...new Set([...(cur?.tags || []), ...(item.tags || [])])];
        if (cur) { if (tags.length !== (cur.tags || []).length) await updateDoc(ref("tv", "mine", sid), { tags }); return; }
        const data = await fetchShowData(sid);
        const last = [...(data.seasons || [])].reverse()[0];
        const done = item.s === "seen";
        await setDoc(ref("tv", "mine", sid), {
          ...data, status: done ? "done" : "want", tags,
          progress: done && data.lastAired ? { s: data.lastAired.s, e: data.lastAired.e } : done && last ? { s: last.n, e: last.eps } : { s: 0, e: 0 },
          addedAt: item.added ? new Date(item.added + "T12:00:00").getTime() : Date.now(), updatedAt: Date.now(),
        });
        imp.applied++;
        return;
      }
      const doc0 = get("movie", "mine", id);
      if (kind === "repair") {
        if (!doc0?.importKey) return; // only touch movies the import created
        if (groups.has(id)) {
          // Other lines really are this movie: rebuild it from them only
          const f = fromItems(groups.get(id).items);
          await updateDoc(ref("movie", "mine", id), {
            status: f.status, seenAt: f.seenAt, myRating: f.myRating, where: f.where, note: f.note, tags: f.tags, lbYear: f.lbYear,
          });
        } else {
          await deleteDoc(ref("movie", "mine", id));
        }
        imp.applied++;
        return;
      }
      const { hit, items } = groups.get(id);
      const f = fromItems(items);
      if (doc0 && !wrong.has(id)) {
        // Already there: only add what is missing, never overwrite what you changed in the app
        const patch = {};
        const tags = [...new Set([...(doc0.tags || []), ...f.tags])].filter((t) => !REMOVED_TAGS.includes(t));
        if (tags.length !== (doc0.tags || []).length) patch.tags = tags;
        if (f.review && !doc0.review) patch.review = f.review;
        if (f.myRating && !doc0.myRating) patch.myRating = f.myRating;
        if (f.where && !doc0.where) patch.where = f.where;
        if (f.note && !doc0.note) patch.note = f.note;
        if (f.status === "seen" && doc0.status !== "seen") { patch.status = "seen"; patch.seenAt = f.seenAt; }
        if (f.lbYear && doc0.lbYear !== f.lbYear) patch.lbYear = f.lbYear;
        if (f.seenAt && !doc0.seenAt && doc0.status === "seen") patch.seenAt = f.seenAt;
        if (Object.keys(patch).length) { await updateDoc(ref("movie", "mine", id), patch); imp.applied++; }
        return;
      }
      if (doc0) {
        // Repaired above; add the review, which a repair does not set
        if (f.review && !doc0.review) await updateDoc(ref("movie", "mine", id), { review: f.review });
        return;
      }
      let data;
      if (f.status === "want") data = await fetchMovieData(id); // full details: runtime, services, cast
      else if (hit.lite) {
        // Only the id is known: fetch the basics (small) for the poster and title
        const d = await tmdb(`/movie/${id}`);
        data = {
          tmdbId: id, title: d.title, originalTitle: d.original_title && d.original_title !== d.title ? d.original_title : null,
          poster: d.poster_path || null, backdrop: d.backdrop_path || null, overview: d.overview || "",
          year: (d.release_date || "").slice(0, 4), releaseDate: d.release_date || null,
          rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, voteCount: d.vote_count ?? null, lang: CONFIG.language, dataV: 0, fetchedAt: 0,
        };
      }
      else data = { // seen movies only need the basics; details are fetched when you open one
        tmdbId: id, title: hit.title, originalTitle: hit.original_title && hit.original_title !== hit.title ? hit.original_title : null,
        poster: hit.poster_path || null, backdrop: hit.backdrop_path || null, overview: hit.overview || "",
        year: (hit.release_date || "").slice(0, 4), releaseDate: hit.release_date || null,
        rating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : null,
        lang: CONFIG.language, dataV: 0, fetchedAt: 0,
      };
      const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== null));
      await setDoc(ref("movie", "mine", id), { ...data, ...clean });
      imp.applied++;
    } catch (err) {
      console.warn("Import save failed", id, err);
    }
  }, 3);
  imp.phase = "applied";
  renderImport();
  toast("Import saved");
}

// An import link (#import=<gzip+base64url JSON>) opens Settings with the import ready to start.
// The part after # never leaves the browser, so the data is not sent to the web server.
async function importFromLink() {
  if (!location.hash.startsWith("#import=")) return;
  const b64 = location.hash.slice(8).replace(/-/g, "+").replace(/_/g, "/");
  history.replaceState(null, "", location.pathname + location.search);
  try {
    const bytes = Uint8Array.from(atob(b64 + "===".slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));
    const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    const data = JSON.parse(text);
    if (data.kind !== "serielistan-movie-import") throw new Error("not an import link");
    imp.items = data.items;
    state.mode = "movie";
    localStorage.setItem("mode", "movie");
    renderShell();
    openSettings();
  } catch (err) { toast("Could not read the import link: " + err.message); }
}


// ---------- Statistics (movies, only your own) ----------
// Every viewing counts, also movies you watched together: they are in your own Watched list too.
const STATS_FROM = 2020; // your sheet starts in 2020; earlier and undated viewings are left out
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const countryName = (() => {
  let dn = null;
  try { dn = new Intl.DisplayNames(["en"], { type: "region" }); } catch {}
  return (code) => { try { return (dn && code && dn.of(code)) || code || "Unknown"; } catch { return code || "Unknown"; } };
})();
// One row per viewing: { m, at (ms or null), year, month, gff }
function viewings() {
  const out = [];
  for (const m of list("movie", "mine")) {
    if (m.status !== "seen") continue;
    const dates = m.views?.length ? m.views.map((d) => new Date(d + "T12:00:00").getTime()) : [m.seenAt || null];
    for (const at of dates) {
      const dt = at ? new Date(at) : null;
      const year = dt ? dt.getFullYear() : null, month = dt ? dt.getMonth() : null;
      // A festival viewing: noted as GFF in your sheet, or labelled GFF that year and seen in Jan or Feb
      // Seen AT the festival: only what your sheet says (note GFF…). The GFF label only means
      // the movie was shown at the festival, which is not the same thing.
      // "GFF2021" only marks the viewing in 2021 (Flee was seen again in 2022, not at the festival)
      const noted = /gff\s*(\d{4})/i.exec(m.note || "");
      const gff = noted ? Number(noted[1]) === year : /gff/i.test(m.note || "");
      if (!year || year < STATS_FROM) continue;
      out.push({ m, at, year, month, gff });
    }
  }
  return out;
}
const hours = (vs) => vs.reduce((s, v) => s + (v.m.runtime || 0), 0) / 60;
// Tables: whole hours, rounded to the nearest hour (79.5 h -> 80 h). Per month under 10 h keeps one decimal.
// The big numbers at the top show hours and minutes: "1018 h 47 min".
const fmtH = (h) => `${Math.round(h)} h`;
const fmtHm = (h) => (h < 10 ? `${h.toFixed(1)} h` : fmtH(h));
const fmtHMin = (h) => fmtDuration(Math.round(h * 60)) || "0 min";
function topList(vs, keyFn, n = 5) {
  const c = new Map();
  for (const v of vs) for (const k of [].concat(keyFn(v.m) || [])) if (k) c.set(k, (c.get(k) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
}
const OTHER_PLACES = ["other", "plex", "tv", "nedladdad", "flygfilm", "iptv"];
const statsState = { year: new Date().getFullYear(), scope: (() => { try { return localStorage.getItem("stats-scope") || "all"; } catch { return "all"; } })() }; // year null = all years
// All / Without GFF / GFF only. GFF only shows the festival view.
const STATS_SCOPES = [["all", "All"], ["nogff", "Without GFF"], ["gff", "GFF only"]];
const scopeSeg = () => `<div class="modes scope">${STATS_SCOPES.map(([k, l]) => `<button class="${statsState.scope === k ? "on" : ""}" data-action="statsScope" data-s="${k}">${l}</button>`).join("")}</div>`;

function renderStats() {
  if (statsState.scope === "gff") return renderGff();
  const main = $("#main");
  main.dataset.view = "stats";
  const noGff = statsState.scope === "nogff";
  const all = viewings().filter((v) => !noGff || !v.gff);
  const now = new Date();
  const years = [...new Set(all.map((v) => v.year).filter(Boolean))].sort((a, b) => b - a);
  const sel = statsState.year;
  const vs = sel ? all.filter((v) => v.year === sel) : all;
  const goalYear = sel || now.getFullYear();
  // Goals only belong to the current goal year; before it starts they are previewed on this year
  const showGoals = goalYear === now.getFullYear() && goalsMine();
  const missingDetails = list("movie", "mine").filter((m) => m.status === "seen" && !m.runtime).length;

  // 1. Tiles
  const rated = [...new Set(vs.map((v) => v.m))].filter((m) => m.myRating);
  const avg = rated.length ? rated.reduce((s, m) => s + m.myRating, 0) / rated.length : null;
  let compare = "";
  if (sel === now.getFullYear()) {
    const dayOfYear = (d) => (d - new Date(d.getFullYear(), 0, 1)) / DAY;
    const lastYear = all.filter((v) => v.year === sel - 1 && dayOfYear(new Date(v.at)) <= dayOfYear(now)).length;
    const diff = vs.length - lastYear;
    compare = `<div class="tile"><div class="v">${diff >= 0 ? "+" : ""}${diff}</div><div class="l">vs ${sel - 1} by today</div></div>`;
  }
  const tiles = `
    <div class="tiles">
      <div class="tile"><div class="v">${vs.length}</div><div class="l">movies${sel ? "" : " in total"}</div></div>
      <div class="tile"><div class="v">${fmtHMin(hours(vs))}</div><div class="l">watched</div></div>
      <div class="tile"><div class="v">${avg ? avg.toFixed(1) + " ★" : "–"}</div><div class="l">average rating</div></div>
      ${compare || (noGff ? "" : `<div class="tile"><div class="v">${vs.filter((v) => !v.gff).length}</div><div class="l">outside GFF</div></div>`)}
    </div>`;

  // 3. Per year
  const perYear = years.map((y) => {
    const yv = all.filter((v) => v.year === y);
    const months = y === now.getFullYear() ? now.getMonth() + 1 : 12;
    const pm = (n) => (n / months).toFixed(1);
    return `<tr class="${sel === y ? "sel" : ""}"><td>${y}</td><td>${yv.length}</td><td class="pm">${pm(yv.length)}</td><td>${fmtH(hours(yv))}</td><td class="pm">${fmtHm(hours(yv) / months)}</td></tr>`;
  }).join("");

  // 4. Month by month
  const maxCell = Math.max(1, ...years.flatMap((y) => MONTHS.map((_, i) => all.filter((v) => v.year === y && v.month === i).length)));
  const grid = `
    <table class="grid"><thead><tr><th></th>${[...years].reverse().map((y) => `<th>${String(y).slice(2)}</th>`).join("")}</tr></thead><tbody>
      ${MONTHS.map((mn, i) => `<tr><th>${mn}</th>${[...years].reverse().map((y) => {
        const n = all.filter((v) => v.year === y && v.month === i).length;
        return `<td style="--a:${n ? 0.15 + 0.85 * (n / maxCell) : 0}">${n || ""}</td>`;
      }).join("")}</tr>`).join("")}
    </tbody></table>`;

  // One year: movies per month as bars, January to December
  let monthBars = "";
  if (sel) {
    const months = sel === now.getFullYear() ? now.getMonth() + 1 : 12;
    const counts = MONTHS.map((_, i) => vs.filter((v) => v.month === i).length);
    const max = Math.max(1, ...counts);
    monthBars = `<section class="card stat"><h3>Per month ${sel} <span class="muted small">Average ${(vs.length / months).toFixed(1)} movies · ${fmtHm(hours(vs) / months)}</span></h3>
      <div class="hist months">${MONTHS.map((mn, i) => `<div class="hcol${i >= months ? " future" : ""}"><div class="hbar" style="height:${Math.round((counts[i] / max) * 100)}%"><span>${counts[i] || ""}</span></div><div class="hlab">${mn}</div></div>`).join("")}</div></section>`;
  }

  // 5. Top lists
  const top = (title, rows, fmt = (k) => esc(k)) => `
    <div class="toplist"><h4>${title}</h4>${rows.length ? `<ol>${rows.map(([k, n]) => `<li><span>${fmt(k)}</span><b>${n}</b></li>`).join("")}</ol>` : `<p class="muted small">No data yet</p>`}</div>`;
  const decade = (m) => { const y = Number(m.firstShown?.slice(0, 4) || m.lbYear || m.year); return y ? `${Math.floor(y / 10) * 10}s` : null; };
  const tops = `
    <div class="tops">
      ${top("Countries", topList(vs, (m) => m.country), (k) => esc(countryName(k)))}
      ${top("Genres", topList(vs, (m) => m.genres))}
      ${top("Directors", topList(vs, (m) => m.directors))}
      ${top("Decades", topList(vs, decade))}
    </div>`;

  // 6. Where
  // "Bio, Roy" is the cinema Roy; everything else (Netflix, Draken, Nedladdad …) is somewhere else
  const isCinema = (w) => /^bio\b/i.test(w || "");
  const cinemaRows = topList(vs.filter((v) => isCinema(v.m.where)), (m) => m.where.replace(/^bio,?\s*/i, "") || "Cinema", 50);
  // Other = not a cinema and not a streaming service: Other, Plex and TV
  const isOtherPlace = (w) => OTHER_PLACES.includes((w || "").trim().toLowerCase());
  const streamRows = topList(vs.filter((v) => v.m.where && !isCinema(v.m.where) && !isOtherPlace(v.m.where)), (m) => m.where, 20);
  const otherRows = topList(vs.filter((v) => isOtherPlace(v.m.where)), (m) => m.where, 10);
  const sum = (rows) => rows.reduce((t, [, n]) => t + n, 0);
  const cinema = sum(cinemaRows), streaming = sum(streamRows), other = sum(otherRows);
  const withWhere = vs.filter((v) => v.m.where).length;
  const pc = (n) => `${Math.round((n / withWhere) * 100)} %`;
  const where = `
    ${withWhere ? `<p class="small">${pc(cinema)} at the cinema · ${pc(streaming)} streaming · ${pc(other)} other ${withWhere < vs.length ? `<button class="btn link small" data-action="noPlace">(${withWhere} of ${vs.length} have a place)</button>` : `<span class="muted">(all ${vs.length} have a place)</span>`}</p>` : ""}
    ${statsState.noPlace && withWhere < vs.length ? `<ol class="best goal-list">${vs.filter((v) => !v.m.where).sort((a, b) => b.at - a.at).map((v) => `<li data-action="open" data-kind="movie" data-id="${v.m.tmdbId}"><span>${esc(v.m.title)} <span class="muted">${esc(yearShown(v.m))}</span></span><span class="muted small">${fmtDate(v.at)}</span></li>`).join("")}</ol>` : ""}
    <div class="tops three">${top(`Cinemas · ${cinema}`, cinemaRows)}${top(`My streaming · ${streaming}`, streamRows)}${top(`Other · ${other}`, otherRows)}</div>`;

  // 7. Ratings
  const steps = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const ratedViews = vs.filter((v) => v.m.myRating);
  const maxR = Math.max(1, ...steps.map((s) => ratedViews.filter((v) => v.m.myRating === s).length));
  const best = [...new Set(vs.map((v) => v.m))].filter((m) => m.myRating).sort((a, b) => b.myRating - a.myRating || (b.seenAt || 0) - (a.seenAt || 0)).slice(0, 5);
  const ratings = `
    <div class="hist">${steps.map((s) => {
      const n = ratedViews.filter((v) => v.m.myRating === s).length;
      return `<div class="hcol"><div class="hbar" style="height:${Math.round((n / maxR) * 100)}%"><span>${n || ""}</span></div><div class="hlab">${s % 1 ? s : s + ""}</div></div>`;
    }).join("")}</div>
    ${best.length ? `<h4>Highest rated</h4><ol class="best">${best.map((m) => `<li data-action="open" data-kind="movie" data-id="${m.tmdbId}"><span>${esc(m.title)} <span class="muted">${esc(yearShown(m))}</span></span><span class="stars">${starText(m.myRating)}</span></li>`).join("")}</ol>` : ""}`;

  main.innerHTML = `${pageH1("Movies · Statistics")}${scopeSeg()}
    <div class="chips">
      <button class="chip ${sel ? "" : "on"}" data-action="statsYear" data-y="">All years</button>
      ${years.map((y) => `<button class="chip ${sel === y ? "on" : ""}" data-action="statsYear" data-y="${y}">${y}</button>`).join("")}
    </div>
    ${missingDetails > 50 ? `<div class="notice small">Hours, countries, genres and directors are missing for ${missingDetails} movies. Import the details file from Claude under <a href="#" data-action="menu">Settings → Import movies</a>.</div>` : ""}
    ${tiles}
    ${monthBars}
    ${showGoals ? `<section class="card stat"><h3>Goals ${GOALS_YEAR()}${goalYear < GOALS_YEAR() ? ` <span class="muted small">preview on ${goalYear}</span>` : ""} <button class="btn link small" data-action="goalsEdit">${statsState.editGoals ? "Done" : "Edit goals"}</button></h3>
      ${statsState.editGoals ? goalsForm() : goalsHtml(goalYear)}</section>` : ""}
    ${sel ? "" : `<section class="card stat"><h3>Per year</h3>
      <div class="scroll-x"><table class="yt"><thead>
        <tr><th>Year</th><th>Movies</th><th>per month</th><th>Hours</th><th>per month</th></tr></thead><tbody>${perYear}</tbody></table></div>
      <p class="muted small">Counted from 2020, when your sheet starts. Every viewing counts, also rewatches. "Per month" uses the months so far this year.</p>
    </section>
    <section class="card stat"><h3>Month by month</h3>${grid}</section>`}
    <section class="card stat"><h3>Top lists ${sel ? sel : "· all years"}</h3>${tops}</section>
    <section class="card stat"><h3>Where you watch</h3>${where}</section>
    <section class="card stat"><h3>Ratings</h3>${ratings}</section>`;
}

// ---------- Goals (personal, per year) ----------
// GFF viewings never count towards a goal. A movie can count towards several sub-goals.
// The goals are for 2027 and on. During 2026 they are shown as a preview on 2026. They never apply to earlier years.
const GOALS_FROM = 2027;
const GOALS_YEAR = () => Math.max(GOALS_FROM, new Date().getFullYear());
const GOAL_DEFAULTS = { total: 50, animation: 1, documentary: 1, nonEnglish: 5, cinema: 2, pre1983: 1 };
const SUBGOALS = [
  ["animation", "Animated", (m) => (m.genres || []).includes("Animation")],
  ["documentary", "Documentary", (m) => (m.genres || []).includes("Documentary")],
  ["nonEnglish", "Not in English", (m) => !!m.originalLanguage && m.originalLanguage !== "en"],
  ["cinema", "At the cinema", (m) => /^bio\b/i.test(m.where || "")],
  ["pre1983", "Released before 1983", (m) => { const y = yearNum(m); return !!y && y < 1983; }],
];
// Goals are Kitty's own: shown to whoever has saved goals, or to the festival owner (Kitty), whose defaults are then saved once.
let goalsAnchored = false;
function goalsMine() {
  const uid = state.user?.uid;
  if (state.users[uid]?.goals) return true;
  if (!fest.shared?.owner || fest.shared.owner !== uid) return false;
  if (!goalsAnchored) { goalsAnchored = true; updateDoc(doc(db, "users", uid), { goals: { ...GOAL_DEFAULTS } }).catch(() => { goalsAnchored = false; }); }
  return true;
}
const myGoals = () => ({ ...GOAL_DEFAULTS, ...(state.users[state.user.uid]?.goals || {}) });
function goalsHtml(year) {
  const g = myGoals();
  const vs = viewings().filter((v) => v.year === year && !v.gff);
  const n = vs.length;
  const now = new Date();
  const start = new Date(year, 0, 1), end = new Date(year + 1, 0, 1);
  const part = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const expected = g.total * part;
  const diff = Math.round(n - expected);
  const weeksLeft = Math.max(0, (end - now) / (7 * DAY));
  let pace = "";
  if (n >= g.total) pace = `<b class="good">Done!</b>`;
  else if (part >= 1) pace = `${g.total - n} short`;
  else if (part > 0) {
    pace = diff >= 0 ? `<span class="good">${diff ? `${diff} ahead of pace` : "On pace"}</span>`
      : `${-diff} behind pace · ${((g.total - n) / Math.max(weeksLeft, 1)).toFixed(1)} a week to make it`;
  }
  const pct = Math.min(100, Math.round((n / g.total) * 100));
  const open = goalOpen.key;
  const subs = SUBGOALS.filter(([k]) => g[k] > 0).map(([k, label, test]) => {
    const c = vs.filter((v) => test(v.m)).length, done = c >= g[k];
    return `<button class="goal-chip ${done ? "done" : ""} ${open === k ? "open" : ""}" data-action="goalOpen" data-k="${k}">${done ? "✓ " : ""}${label} <b>${Math.min(c, g[k])}/${g[k]}</b></button>`;
  }).join("");
  // Tap a goal to see the movies that count for it
  let listed = "";
  if (open) {
    const test = open === "total" ? () => true : SUBGOALS.find(([k]) => k === open)?.[2];
    const hits = test ? vs.filter((v) => test(v.m)).sort((a, b) => b.at - a.at) : [];
    listed = `<ol class="best goal-list">${hits.length ? hits.map((v) => `<li data-action="open" data-kind="movie" data-id="${v.m.tmdbId}"><span>${esc(v.m.title)} <span class="muted">${esc(yearShown(v.m))}</span></span><span class="muted small">${fmtDate(v.at)}</span></li>`).join("") : `<li class="muted small">None yet this year.</li>`}</ol>`;
  }
  return `<button class="goal-main ${open === "total" ? "open" : ""}" data-action="goalOpen" data-k="total"><b>${n}</b> of ${g.total} movies <span class="muted small">· not counting GFF</span></button>
    ${(() => {
      // Planned for this year but not seen yet: the light part of the bar
      const yp = planned().filter((m) => m.plan.startsWith(`${year}-`) && !planSeen(m)).length;
      const pp = Math.min(100 - pct, Math.round((yp / g.total) * 100));
      return `<div class="bar big gplan"><span class="pl" style="width:${pct + pp}%"></span><span style="width:${pct}%"></span></div>
    ${yp ? `<p class="plegend"><span>Dark: seen</span><span>Light: ${yp} planned, not seen yet</span></p>` : ""}`;
    })()}
    <p class="small">${pace}</p>
    ${subs ? `<div class="goal-chips">${subs}</div>` : ""}${listed}`;
}
const goalOpen = { key: null };
const epKey = (n) => (n ? `S${n.s}E${n.e}` : "");
const epsHidden = () => state.users[state.user.uid]?.epsHidden || {};
function goalsForm() {
  const g = myGoals();
  const row = (k, label) => `<label class="goal-row"><span>${label}</span><input type="number" min="0" max="999" inputmode="numeric" data-goal="${k}" value="${g[k]}"></label>`;
  return `<p class="muted small">Your own goals. GFF viewings never count. Set 0 to hide a goal.</p>
    ${row("total", "Movies in a year")}
    ${SUBGOALS.map(([k, label]) => row(k, label)).join("")}
    <button class="btn small" data-action="goalsSave">Save goals</button>`;
}

// ---------- GFF statistics ----------
// A GFF viewing is one with a GFF note for that year (for example GFF2026#21).
const gffNo = (m) => { const r = /gff\s*\d{4}\s*#\s*(\d+)/i.exec(m.note || ""); return r ? Number(r[1]) : null; };
function renderGff() {
  const main = $("#main");
  main.dataset.view = "gff";
  const all = viewings().filter((v) => v.gff);
  const years = [...new Set(all.map((v) => v.year))].sort((a, b) => b - a);
  if (!years.length) { main.innerHTML = `${pageH1("Movies · Statistics")}${scopeSeg()}<p class="empty">No GFF viewings yet. A viewing counts as GFF when its Note says so, for example GFF2027#1.</p>`; return; }
  const sel = statsState.year && years.includes(statsState.year) ? statsState.year : null;
  const vs = sel ? all.filter((v) => v.year === sel) : all;
  const avgOf = (list) => { const r = list.filter((v) => v.m.myRating); return r.length ? (r.reduce((s, v) => s + v.m.myRating, 0) / r.length).toFixed(1) + " ★" : "–"; };
  const days = (list) => new Set(list.map((v) => new Date(v.at).toDateString())).size;
  const perYear = years.map((y) => {
    const yv = all.filter((v) => v.year === y), d = days(yv);
    const cin = yv.filter((v) => /^bio\b/i.test(v.m.where || "")).length, dra = yv.filter((v) => /^draken$/i.test((v.m.where || "").trim())).length;
    return `<tr class="${sel === y ? "sel" : ""}"><td>${y}</td><td>${yv.length}</td><td>${fmtH(hours(yv))}</td><td>${d}</td><td>${d ? (yv.length / d).toFixed(1) : "–"}</td><td class="sep">${cin}</td><td>${dra}</td><td class="sep">${avgOf(yv)}</td></tr>`;
  }).join("");
  const top = (title, rows, fmt = (k) => esc(k)) => `
    <div class="toplist"><h4>${title}</h4>${rows.length ? `<ol>${rows.map(([k, n]) => `<li><span>${fmt(k)}</span><b>${n}</b></li>`).join("")}</ol>` : `<p class="muted small">No data yet</p>`}</div>`;
  const best = [...new Set(vs.map((v) => v.m))].filter((m) => m.myRating).sort((a, b) => b.myRating - a.myRating || (gffNo(a) || 999) - (gffNo(b) || 999)).slice(0, 10);
  const lst = sel ? [...vs].sort((a, b) => (gffNo(a.m) || 999) - (gffNo(b.m) || 999) || a.at - b.at) : [];
  main.innerHTML = `${pageH1("Movies · Statistics")}${scopeSeg()}
    <div class="chips">
      <button class="chip ${sel ? "" : "on"}" data-action="statsYear" data-y="">All years</button>
      ${years.map((y) => `<button class="chip ${sel === y ? "on" : ""}" data-action="statsYear" data-y="${y}">${y}</button>`).join("")}
    </div>
    <div class="tiles">
      <div class="tile"><div class="v">${vs.length}</div><div class="l">movies at GFF</div></div>
      <div class="tile"><div class="v">${fmtHMin(hours(vs))}</div><div class="l">watched</div></div>
      <div class="tile"><div class="v">${days(vs) ? (vs.length / days(vs)).toFixed(1) : "–"}</div><div class="l">movies per festival day</div></div>
      <div class="tile"><div class="v">${avgOf(vs)}</div><div class="l">average rating</div></div>
    </div>
    <section class="card stat"><h3>Per festival</h3>
      <div class="scroll-x"><table class="yt"><thead><tr><th>Year</th><th>Movies</th><th>Hours</th><th>Festival days</th><th>Movies per day</th><th class="sep">In cinemas</th><th>At Draken</th><th class="sep">Rating</th></tr></thead><tbody>${perYear}</tbody></table></div></section>
    ${best.length ? `<section class="card stat"><h3>Best rated ${sel || "· all years"}</h3><ol class="best">${best.map((m) => `<li data-action="open" data-kind="movie" data-id="${m.tmdbId}"><span>${esc(m.title)} <span class="muted">${esc(yearShown(m))}</span></span><span class="stars">${starText(m.myRating)}</span></li>`).join("")}</ol></section>` : ""}
    <section class="card stat"><h3>Where the movies came from ${sel || "· all years"}</h3><div class="tops">
      ${top("Countries", topList(vs, (m) => m.country, 8), (k) => esc(countryName(k)))}
      ${top("Languages", topList(vs, (m) => m.originalLanguage, 8), (k) => esc(languageName(k)))}
      ${top("Genres", topList(vs, (m) => m.genres, 8))}
      ${top("Places", topList(vs, (m) => m.where, 8))}
    </div></section>
    ${sel ? `<section class="card stat"><h3>All movies at GFF ${sel}</h3>
      <table class="yt gfflist"><thead><tr><th>#</th><th>Movie</th><th>Date</th><th>Where</th><th>Rating</th></tr></thead><tbody>
      ${lst.map((v) => `<tr data-action="open" data-kind="movie" data-id="${v.m.tmdbId}"><td>${gffNo(v.m) ?? ""}</td><td>${esc(v.m.title)}</td><td>${fmtDate(v.at)}</td><td>${esc((v.m.where || "").replace(/^bio,?\s*/i, ""))}</td><td><span class="stars">${starText(v.m.myRating)}</span></td></tr>`).join("")}
      </tbody></table></section>` : `<p class="muted small">Pick a year to see every movie in GFF-number order.</p>`}`;
}

// ---------- Wrong movie ----------
// A movie matched to the wrong TMDB title (often from the import): everything you added moves to the right one.
const wrongState = { id: null, results: null };
// Fields that are yours, not TMDB's. They follow the movie to the right title.
const MOVE_MINE = ["notShort", "status", "addedAt", "seenAt", "myRating", "review", "tags", "where", "note", "views", "vinfo", "together", "rewatch", "myInterest", "exported", "updatedAt", "plan", "planAt"];
function wrongMovieHtml(m) {
  if (wrongState.id !== String(m.tmdbId)) return `<p class="small"><button class="btn link small" data-action="wrongOpen">Wrong movie?</button></p>`;
  const r = wrongState.results;
  return `<section class="wrong-box">
    <h3>Wrong movie?</h3>
    <p class="muted small">Paste the link to the right movie on themoviedb.org, or write its title. Your date, rating, place, note, comment and labels move to it, and ${esc(m.title)} is removed.</p>
    <div class="row-in"><input id="wrongQ" placeholder="themoviedb.org/movie/… or a title" autocomplete="off"><button class="btn small" data-action="wrongFind">Find</button></div>
    ${r ? `<ul class="hlist">${r.length ? r.map((x) => `<li><span><b>${esc(x.title)}</b> <span class="muted">${esc((x.release_date || "").slice(0, 4))}</span></span> <button class="btn link small" data-action="wrongPick" data-to="${x.id}">This one</button></li>`).join("") : `<li class="muted small">Nothing found.</li>`}</ul>` : ""}
    <button class="btn link small" data-action="wrongClose">Cancel</button>
  </section>`;
}
async function replaceMovie(oldId, newId, ask = true) {
  oldId = String(oldId); newId = String(newId);
  const old = get("movie", "mine", oldId);
  if (!old) return;
  if (oldId === newId) return toast("That is the same movie");
  const d = await fetchMovieData(newId);
  if (ask && !confirm(`Move everything from ${old.title} to ${d.title} (${d.year})? ${old.title} is removed from your movies.`)) return;
  const keep = Object.fromEntries(MOVE_MINE.filter((k) => old[k] != null).map((k) => [k, old[k]]));
  const there = get("movie", "mine", newId);
  if (there) {
    // You already had the right movie: fill in what it lacks, and keep every viewing date
    for (const k of Object.keys(keep)) if (there[k] != null && k !== "views" && !(k === "status" && keep.status === "seen")) delete keep[k];
    const views = [...new Set([...(there.views || []), ...(old.views || [])])].sort();
    if (views.length) keep.views = views;
    if (there.status === "seen" && old.status === "seen") {
      // Both seen: every viewing keeps its own rating, place, note and comment
      const byDate = new Map(viewingsOf(old).map((v) => [v.date, v]));
      viewingsOf(there).forEach((v) => byDate.set(v.date, { ...byDate.get(v.date), ...Object.fromEntries(Object.entries(v).filter(([, x]) => x)) }));
      Object.assign(keep, viewingsFields([...byDate.values()]));
    }
  }
  await setDoc(ref("movie", "mine", newId), { ...(there || {}), ...baseData(d), ...keep });
  // The shared copy, if there is one, moves too
  const oldOurs = get("movie", "ours", oldId);
  if (oldOurs && !get("movie", "ours", newId)) {
    const shared = Object.fromEntries(Object.entries(oldOurs).filter(([k]) => !(k in d)));
    await setDoc(ref("movie", "ours", newId), { ...baseData(d), ...shared });
    await deleteDoc(ref("movie", "ours", oldId));
  }
  await deleteDoc(ref("movie", "mine", oldId));
  wrongState.id = null; wrongState.results = null;
  if (!ask) return true;
  toast(`Moved to ${d.title}`);
  state.open = { kind: "movie", id: newId }; // the open card now shows the right movie
  renderSheet(); $("#sheet").scrollTop = 0;
}
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-action^='wrong']");
  if (!t) return;
  const id = state.open?.id;
  try {
    switch (t.dataset.action) {
      case "wrongOpen": wrongState.id = String(id); wrongState.results = null; renderSheet(); return $("#wrongQ")?.focus();
      case "wrongClose": wrongState.id = null; wrongState.results = null; return renderSheet();
      case "wrongFind": {
        const q = ($("#wrongQ")?.value || "").trim();
        if (!q) return toast("Paste a link or write a title");
        const link = /themoviedb\.org\/movie\/(\d+)/.exec(q) || /^(\d+)$/.exec(q);
        if (link) return replaceMovie(id, link[1]);
        const r = await tmdb("/search/movie", { query: q });
        wrongState.results = (r.results || []).slice(0, 8);
        $("#wrongQ")?.blur(); renderSheet(); $("#wrongQ").value = q; return;
      }
      case "wrongPick": return replaceMovie(id, t.dataset.to);
    }
  } catch (err) { toast("Could not move: " + err.message); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "wrongQ") $("[data-action=wrongFind]")?.click(); });

// ---------- Shorts ----------
// Short films have their own log in users/{uid}/shorts, one document per viewing.
// They are never mixed with feature films: not in Watched, statistics, goals, search, exports or Help me pick.
const SHORT_MAX = 59; // minutes: under an hour is a short, as in your sheet. Such movies are offered a move to Shorts
const foldPref = (k, dflt) => { try { const v = localStorage.getItem(k); return v == null ? dflt : v === "1"; } catch { return dflt; } };
const shortsState = { logOpen: foldPref("shorts-log-open", false), yearsOpen: foldPref("shorts-years-open", true), year: null, scope: (() => { try { return localStorage.getItem("shorts-scope") || "all"; } catch { return "all"; } })(), edit: null, results: null };
// Country names as in your sheet: USA and UK, the rest in full
const shortCountry = (code) => ({ US: "USA", GB: "UK" })[code] || countryName(code);
const shortIsGff = (s) => /gff/i.test(s.note || "");
const shortYear = (s) => Number((s.date || "").slice(0, 4)) || null;
const shortId = (title, date) => `${date || "nodate"}_${(title || "short").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "short"}`;
const shortsRef = (id) => doc(db, "users", state.user.uid, "shorts", id);
const allPlaces = () => [...new Set([...list("movie", "mine").map((m) => m.where), ...state.shorts.map((s) => s.where)].filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
// Movies in your own list that are really shorts (40 minutes or less)
const shortLookingMovies = () => list("movie", "mine").filter((m) => m.status === "seen" && m.runtime && m.runtime <= SHORT_MAX && !m.notShort);

function listenShorts() {
  unsubs.push(onSnapshot(collection(db, "users", state.user.uid, "shorts"), (snap) => {
    state.shorts = snap.docs.map((d) => ({ ...d.data(), _id: d.id }));
    state.shortsLoaded = true; state.shortsErr = null;
    if (startedBackgroundWork) moveShortMovies();
    if (state.tab.movie === "shorts" || settingsOpen) renderSoon();
  }, (err) => { state.shortsErr = err; state.shortsLoaded = true; render(); }));
}

function shortForm(s) {
  const r = shortsState.results;
  const places = allPlaces();
  return `<section class="card stat short-form">
    <h3>${s._id ? "Edit short" : "Log a short"}</h3>
    <label class="field-label" for="shTitle">Title</label>
    <div class="row-in"><input id="shTitle" data-short value="${esc(s.title || "")}" placeholder="Title" autocomplete="off"><button class="btn small" data-action="shortFind">Find on TMDB</button></div>
    ${r ? `<ul class="hlist sh-results">${r.length ? r.map((x) => `<li data-action="shortPick" data-id="${x.id}"><b>${esc(x.title)}</b> <span class="muted">${esc((x.release_date || "").slice(0, 4))}</span></li>`).join("") : `<li class="muted small">Not found on TMDB. Fill in the rest yourself.</li>`}</ul>` : ""}
    <div class="grid2">
      <div><label class="field-label" for="shDate">Date</label><input id="shDate" data-short inputmode="numeric" placeholder="YYYY-MM-DD" value="${esc(s.date || todayISO())}" autocomplete="off"></div>
      <div><label class="field-label" for="shLen">Length (min)</label><input id="shLen" data-short inputmode="numeric" value="${esc(s.runtime ?? "")}" autocomplete="off"></div>
      <div><label class="field-label" for="shYear">Year</label><input id="shYear" data-short inputmode="numeric" value="${esc(s.year || "")}" autocomplete="off"></div>
      <div><label class="field-label" for="shCountry">Country</label><input id="shCountry" data-short value="${esc(s.country || "")}" autocomplete="off"></div>
    </div>
    <label class="field-label" for="shWhere">Where did you watch it?</label>
    <select id="shWhere" class="field" data-short>
      <option value="">Not set</option>
      ${places.map((w) => `<option value="${esc(w)}" ${w === s.where ? "selected" : ""}>${esc(w)}</option>`).join("")}
      <option value="__new">New place…</option>
    </select>
    <input id="shWhereNew" class="where-new" data-short hidden placeholder="Name of the new place" autocomplete="off">
    <label class="field-label" for="shRating">Rating</label>
    <select id="shRating" class="field" data-short>
      <option value="">No rating</option>
      ${[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((v) => `<option value="${v}" ${s.rating === v ? "selected" : ""}>${starText(v)} ${v}</option>`).join("")}
    </select>
    <label class="field-label" for="shNote">Note <span class="muted">(for example GFF2027 if you saw it at the festival)</span></label>
    <input id="shNote" data-short value="${esc(s.note || "")}" placeholder="Note" autocomplete="off">
    <label class="field-label" for="shComment">Comment</label>
    <textarea id="shComment" data-short rows="3" placeholder="Write a comment…">${esc(s.comment || "")}</textarea>
    <input type="hidden" id="shTmdb" value="${esc(s.tmdbId || "")}">
    <div class="acts">
      <button class="btn primary" data-action="shortSave">Save</button>
      <button class="btn link small" data-action="shortCancel">Cancel</button>
      ${s._id ? `<button class="btn link small red" data-action="shortDelete">Delete</button>` : ""}
    </div>
  </section>`;
}

function renderShorts() {
  const main = $("#main");
  main.dataset.view = "shorts";
  const head = `${pageH1("Movies · Shorts")}`;
  if (state.shortsErr) {
    main.innerHTML = `${head}<div class="notice">Shorts need a small change in the database rules before they work. Follow the steps Claude gave you for <b>Firebase → Firestore → Rules</b>, then reload the app.<br><span class="muted small">${esc(state.shortsErr.code || state.shortsErr.message || "")}</span></div>`;
    return;
  }
  if (!state.shortsLoaded) { main.innerHTML = `${head}<div class="splash"><div class="spinner"></div></div>`; return; }
  const sc = shortsState.scope;
  const all = state.shorts.filter((s) => sc === "all" || (sc === "gff") === shortIsGff(s));
  const years = [...new Set(all.map(shortYear).filter(Boolean))].sort((a, b) => b - a);
  const sel = shortsState.year && years.includes(shortsState.year) ? shortsState.year : null;
  const vs = sel ? all.filter((s) => shortYear(s) === sel) : all;
  const mins = (l) => l.reduce((t, s) => t + (Number(s.runtime) || 0), 0);
  const rated = vs.filter((s) => s.rating);
  const editing = shortsState.edit === "new" ? {} : shortsState.edit ? state.shorts.find((s) => s._id === shortsState.edit) : null;
  const top = (title, rows) => `<div class="toplist"><h4>${title}</h4>${rows.length ? `<ol>${rows.map(([k, n]) => `<li><span>${esc(k)}</span><b>${n}</b></li>`).join("")}</ol>` : `<p class="muted small">No data yet</p>`}</div>`;
  const count = (f, n = 8) => { const c = {}; vs.forEach((s) => { const k = f(s); if (k) c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "sv")).slice(0, n); };
  const perYear = years.map((y) => { const yv = all.filter((s) => shortYear(s) === y); return `<tr class="${sel === y ? "sel" : ""}"><td>${y}</td><td>${yv.length}</td><td>${fmtDuration(mins(yv)) || "–"}</td><td>${yv.filter(shortIsGff).length}</td></tr>`; }).join("");
  const log = [...vs].sort((a, b) => (b.date || "").localeCompare(a.date || "") || (a.title || "").localeCompare(b.title || "", "sv"));
  const looks = shortLookingMovies();
  main.innerHTML = `${head}
    <div class="modes scope">${STATS_SCOPES.map(([k, l]) => `<button class="${sc === k ? "on" : ""}" data-action="shortScope" data-s="${k}">${l}</button>`).join("")}</div>
    <div class="chips">
      <button class="chip ${sel ? "" : "on"}" data-action="shortYear" data-y="">All years</button>
      ${years.map((y) => `<button class="chip ${sel === y ? "on" : ""}" data-action="shortYear" data-y="${y}">${y}</button>`).join("")}
    </div>
    ${editing ? shortForm(editing) : `<button class="btn primary wide" data-action="shortNew">＋ Log a short</button>`}
    ${looks.length ? `<div class="notice small"><b>${looks.length} ${looks.length === 1 ? "movie is" : "movies are"} under an hour long.</b> Move them here so they are not counted as feature films. ${looks.length > 1 ? `<button class="btn small" data-action="shortMoveAll">Move all ${looks.length} to Shorts</button>` : ""}
      <ul class="hlist">${looks.map((m) => `<li><span data-action="open" data-kind="movie" data-id="${m.tmdbId}"><b>${esc(m.title)}</b> <span class="muted">${esc(yearShown(m))} · ${m.runtime} min</span></span> <span><button class="btn link small" data-action="shortMove" data-id="${m.tmdbId}">Move to Shorts</button> <button class="btn link small" data-action="shortKeep" data-id="${m.tmdbId}">Keep as movie</button></span></li>`).join("")}</ul></div>` : ""}
    <div class="tiles">
      <div class="tile"><div class="v">${vs.length}</div><div class="l">shorts${sel ? "" : " in total"}</div></div>
      <div class="tile"><div class="v">${fmtDuration(mins(vs)) || "0 min"}</div><div class="l">watched</div></div>
      <div class="tile"><div class="v">${vs.length ? Math.round(mins(vs) / vs.length) + " min" : "–"}</div><div class="l">average length</div></div>
      <div class="tile"><div class="v">${rated.length ? (rated.reduce((t, s) => t + s.rating, 0) / rated.length).toFixed(1) + " ★" : "–"}</div><div class="l">average rating</div></div>
    </div>
    ${sel ? "" : `<details class="card stat logfold" id="shortYears" ${shortsState.yearsOpen ? "open" : ""}><summary><h3>Per year</h3></summary><div class="scroll-x"><table class="yt"><thead><tr><th>Year</th><th>Shorts</th><th>Time</th><th>At GFF</th></tr></thead><tbody>${perYear}</tbody></table></div></details>`}
    <section class="card stat"><h3>Top lists ${sel || "· all years"}</h3><div class="tops">${top("Countries", count((s) => s.country))}${top("Places", count((s) => s.where))}</div></section>
    <details class="card stat logfold" id="shortLog" ${shortsState.logOpen ? "open" : ""}><summary><h3>Log ${sel || "· all years"} <span class="muted small">${log.length}</span></h3></summary>
      ${log.length ? `<div class="scroll-x"><table class="yt gfflist shortlog"><thead><tr><th>Date</th><th>Short</th><th>Length</th><th>Where</th><th>Rating</th></tr></thead><tbody>
        ${log.map((s) => `<tr data-action="shortEdit" data-sid="${esc(s._id)}"><td>${fmtDate(s.date)}</td><td>${esc(s.title)} <span class="muted small">${esc([s.year, s.country].filter(Boolean).join(" · "))}${s.note ? ` · ${esc(s.note)}` : ""}</span></td><td>${s.runtime ? s.runtime + " min" : ""}</td><td>${esc((s.where || "").replace(/^bio,?\s*/i, ""))}</td><td><span class="stars">${starText(s.rating)}</span></td></tr>`).join("")}
      </tbody></table></div>` : `<p class="muted small">No shorts logged yet.</p>`}</details>
`;
}

// ---------- Plan: which of your own movies you mean to see which month ----------
// Private: the plan is stored on your own copy of each movie (users/{uid}/movies), as plan "2027-01" or "someday",
// and planAt (when it was first planned). Shorts and series are not planned.
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const planKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const planShift = (k, n) => planKey(new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1));
const planMonth = (k) => (k === "someday" ? "Someday" : MONTHS_LONG[+k.slice(5) - 1]);
const planLabel = (k) => (k === "someday" ? "Someday" : `${planMonth(k)} ${k.slice(0, 4)}`);
const planState = { year: null, month: null, q: "", local: [], tmdb: null, pickFor: null };
const planned = () => list("movie", "mine").filter((m) => m.plan);
const planItems = (k) => planned().filter((m) => m.plan === k).sort((a, b) => (a.planAt || 0) - (b.planAt || 0) || titleOf(a).localeCompare(titleOf(b), "sv"));
// Seen for the plan: a viewing dated in the planned month or later, or on or after the day it was planned
// (so a viewing you log a few days late still counts, and one from years ago does not).
const planSeenAt = (m) => {
  if (m.status !== "seen") return null;
  const from = [m.planAt ? new Date(m.planAt).toLocaleDateString("sv-SE") : null, /^\d{4}-\d{2}$/.test(m.plan || "") ? `${m.plan}-01` : null].filter(Boolean).sort()[0];
  const hit = viewDates(m).filter((d) => !from || d >= from).pop();
  return hit ? new Date(hit + "T12:00:00").getTime() : null;
};
const planSeen = (m) => planSeenAt(m) !== null;
const planMins = (ms) => ms.reduce((t, m) => t + (Number(m.runtime) || 0), 0);
// How many movies you usually see in a month: the last 12 months
const planPace = () => { const from = Date.now() - 365 * DAY; return viewings().filter((v) => v.at && v.at >= from).length / 12; };
// Yellow: more than you usually see in a month. Red: a lot more.
function planLoad(k) {
  if (k === "someday" || k < planKey()) return null;
  const pace = planPace(), n = planItems(k).length;
  if (!pace || !n) return null;
  return n > pace * 1.6 ? "red" : n > pace * 1.2 ? "yellow" : null;
}
const LOAD_COL = { yellow: "#f6d55c", red: "#ff6b5b" };
const loadDot = (k) => { const l = planLoad(k); return l ? `<span class="pload" style="background:${LOAD_COL[l]}" title="More than you usually watch in a month (about ${Math.round(planPace())})"></span>` : ""; };
const planWhere = (m) => { const svc = ourServices(); const s = (m.providers?.stream || []).filter((p) => svc?.has(p.id)); return (s.length ? s : m.providers?.stream || []).slice(0, 2).map((p) => p.name).join(", "); };

async function setPlan(id, key) {
  id = String(id);
  const m = myMovie(id);
  try {
    if (!m) {
      if (!key) return;
      const ours = get("movie", "ours", id);
      const data = String(state.preview?.tmdbId) === id ? state.preview : ours || (await K.movie.fetch(id));
      await setDoc(ref("movie", "mine", id), { ...baseData(data), status: "want", addedAt: Date.now(), plan: key, planAt: Date.now() });
      checkOverlapAfterAdd("movie", id, data);
      return toast(`${titleOf(data)} added to your watchlist and planned for ${planLabel(key)}`);
    }
    if (!key) { await save("movie", "mine", id, { plan: deleteField(), planAt: deleteField() }); return toast(`${titleOf(m)} removed from the plan`); }
    if (m.plan === key) return;
    // Moving keeps the day it was first planned, so a viewing in between still counts
    await save("movie", "mine", id, { plan: key, planAt: m.plan ? m.planAt || Date.now() : Date.now() });
    toast(`${titleOf(m)} planned for ${planLabel(key)}`);
  } catch (err) { toast("Could not save the plan: " + err.message); }
}

function renderPlan() {
  const main = $("#main");
  main.dataset.view = "plan";
  if (planState.month) return renderPlanMonth(main);
  const now = planKey();
  const Y = planState.year || new Date().getFullYear();
  const keys = MONTHS_LONG.map((_, i) => `${Y}-${String(i + 1).padStart(2, "0")}`);
  const inYear = keys.flatMap(planItems), some = planItems("someday");
  const unseen = inYear.filter((m) => !planSeen(m));
  const mon = (k) => {
    const items = planItems(k);
    const cls = k === "someday" ? "some" : k === now ? "now" : k < now ? "past" : "";
    return `<div class="mon ${cls}" data-action="planOpen" data-k="${k}" data-drop="${k}" role="button" tabindex="0">
      <h3>${planMonth(k)}<small>${items.length ? `${items.length} ${items.length === 1 ? "movie" : "movies"}${planMins(items) ? ` · ${fmtDuration(planMins(items))}` : ""}` : ""}${loadDot(k)}</small></h3>
      ${items.length ? `<ul>${items.map((m) => `<li data-pdrag="${m.tmdbId}"><span class="pdot ${planSeen(m) ? "seen" : ""}"></span><span class="pt">${esc(titleOf(m))}</span></li>`).join("")}</ul>` : `<span class="muted small">Nothing planned</span>`}
    </div>`;
  };
  main.innerHTML = `${pageH1("Movies · Plan")}
    <div class="yrow"><button class="btn" data-action="planYear" data-y="${Y - 1}" aria-label="Previous year">←</button><h2>${Y}</h2><button class="btn" data-action="planYear" data-y="${Y + 1}" aria-label="Next year">→</button></div>
    <div class="tiles">
      <div class="tile"><div class="v">${inYear.length}</div><div class="l">movies planned ${Y}</div></div>
      <div class="tile"><div class="v">${fmtDuration(planMins(unseen)) || "0 min"}</div><div class="l">left to watch</div></div>
      <div class="tile"><div class="v">${inYear.length - unseen.length}</div><div class="l">of them seen</div></div>
      <div class="tile"><div class="v">${some.length}</div><div class="l">on Someday</div></div>
    </div>
    <div class="plegend"><span><span class="pdot"></span> not seen</span><span><span class="pdot seen"></span> seen</span><span><span class="pload" style="background:${LOAD_COL.yellow}"></span> more than you usually watch in a month</span></div>
    <div class="pgrid">${keys.map(mon).join("")}${mon("someday")}</div>
    <p class="muted small">Drag a movie to another month (on a phone: hold it a moment, then drag). Tap a month to open it.</p>`;
}

function renderPlanMonth(main) {
  const k = planState.month, now = planKey();
  const items = planItems(k), seen = items.filter(planSeen), left = items.filter((m) => !planSeen(m));
  const daysLeft = k === now ? Math.ceil((new Date(+k.slice(0, 4), +k.slice(5), 1) - Date.now()) / DAY) : null;
  const next = k === "someday" ? now : k < now ? now : planShift(k, 1);
  const nav = k === "someday" ? `<h2>Someday</h2>`
    : `<button class="btn" data-action="planOpen" data-k="${planShift(k, -1)}" aria-label="Previous month">←</button><h2>${planLabel(k)}</h2><button class="btn" data-action="planOpen" data-k="${planShift(k, 1)}" aria-label="Next month">→</button>`;
  main.innerHTML = `${pageH1("Movies · Plan")}
    <button class="btn small" data-action="planBack">← Whole year</button>
    <div class="yrow">${nav}</div>
    <div class="tiles">
      <div class="tile"><div class="v">${items.length}</div><div class="l">${items.length === 1 ? "movie" : "movies"} planned</div></div>
      <div class="tile"><div class="v">${seen.length} of ${items.length}</div><div class="l">seen</div></div>
      <div class="tile"><div class="v">${fmtDuration(planMins(left)) || "0 min"}</div><div class="l">left to watch</div></div>
      ${daysLeft !== null ? `<div class="tile"><div class="v">${daysLeft} ${daysLeft === 1 ? "day" : "days"}</div><div class="l">left of ${planMonth(k)}</div></div>` : `<div class="tile"><div class="v">${loadDot(k) || "–"}</div><div class="l">${planLoad(k) ? "more than you usually watch" : "load"}</div></div>`}
    </div>
    ${items.length ? `<div class="bar big"><span style="width:${Math.round((seen.length / items.length) * 100)}%"></span></div>` : ""}
    <div class="pq"><input id="planQ" type="search" placeholder="Add to plan: search your watchlist or TMDB…" autocomplete="off" value="${esc(planState.q)}"><div id="planRes">${planResultsHtml()}</div></div>
    ${items.length ? items.map((m) => {
      const s = planSeenAt(m);
      return `<div class="pitem ${s ? "seen" : ""}" data-action="open" data-kind="movie" data-id="${m.tmdbId}">
        <div class="mini">${m.poster ? `<img loading="lazy" src="${img(m.poster, "w92")}" alt="">` : ""}</div>
        <div class="pinfo"><div class="t">${esc(titleOf(m))}</div><div class="m">${esc([yearShown(m), m.runtime && fmtDuration(m.runtime), planWhere(m)].filter(Boolean).join(" · "))}</div>
        ${s ? `<div class="m good">Seen ${fmtDate(s)}</div>` : ""}</div>
        ${s ? "" : `<div class="acts"><button class="btn link small" data-action="planMove" data-id="${m.tmdbId}" data-k="${next}">${k === "someday" || k < now ? `To ${planMonth(now)}` : "Next month"} →</button><button class="btn link small" data-action="planRemove" data-id="${m.tmdbId}">Remove</button></div>`}
      </div>`;
    }).join("") : `<p class="muted">Nothing planned for ${planLabel(k)} yet. Search above, or use <b>Add to plan</b> on a movie.</p>`}`;
}

// Search when adding to a month: your watchlist first, then TMDB
let planTimer = null;
function planSearch(q) {
  planState.q = q;
  const n = normTitle(q.trim());
  planState.local = n ? list("movie", "mine").filter((m) => m.plan !== planState.month && (m.status === "want" || m.rewatch) && normTitle(`${titleOf(m)} ${m.originalTitle || ""}`).includes(n)).slice(0, 6) : [];
  planState.tmdb = null;
  clearTimeout(planTimer);
  if (q.trim().length >= 2) planTimer = setTimeout(async () => {
    try {
      const r = await tmdb("/search/movie", { query: q.trim() });
      if (planState.q !== q) return;
      planState.tmdb = (r.results || []).filter((x) => !planState.local.some((m) => m.tmdbId === x.id)).slice(0, 6);
    } catch { planState.tmdb = []; }
    const box = $("#planRes"); if (box) box.innerHTML = planResultsHtml();
  }, 350);
  const box = $("#planRes"); if (box) box.innerHTML = planResultsHtml();
}
function planResultsHtml() {
  if (!planState.q.trim()) return "";
  const row = (id, title, meta, poster, where) => `<li><span class="mini">${poster ? `<img src="${img(poster, "w92")}" alt="">` : ""}</span><span class="pinfo"><b>${esc(title)}</b> <span class="muted small">${esc(meta)}</span>${where ? `<br><span class="muted small">${esc(where)}</span>` : ""}</span><button class="btn small" data-action="planAdd" data-id="${id}">＋ Add</button></li>`;
  const local = planState.local.map((m) => row(m.tmdbId, titleOf(m), [yearShown(m), m.runtime && fmtDuration(m.runtime)].filter(Boolean).join(" · "), m.poster, m.plan ? `Now in ${planLabel(m.plan)}` : "On your watchlist"));
  const web = (planState.tmdb || []).map((r) => row(r.id, r.title, (r.release_date || "").slice(0, 4), r.poster_path, myMovie(r.id) ? (myMovie(r.id).status === "seen" ? "You have seen it" : "") : "Not on your watchlist: it is added"));
  return `<ul class="pres">${local.join("")}${planState.tmdb === null && planState.q.trim().length >= 2 ? `<li class="muted small">Searching TMDB…</li>` : web.join("")}${!local.length && planState.tmdb && !web.length ? `<li class="muted small">Nothing found</li>` : ""}</ul>`;
}
document.addEventListener("input", (e) => { if (e.target.id === "planQ") planSearch(e.target.value); });

// The plan on a movie's sheet
function planSheetHtml(id) {
  const m = myMovie(id);
  if (m && m.runtime && m.runtime <= SHORT_MAX && !m.notShort) return "";
  const cur = m?.plan;
  const now = planKey();
  if (cur && planState.pickFor !== id) {
    return `<div class="pbox"><b>Planned: ${planLabel(cur)}</b>${m && planSeen(m) ? ` <span class="good small">· seen</span>` : ""}
      <span class="pbtns"><button class="btn link small" data-action="planPick" data-id="${id}">Change</button><button class="btn link small" data-action="planRemove" data-id="${id}">Remove from plan</button></span></div>`;
  }
  if (planState.pickFor !== id) return `<button class="btn wide" data-action="planPick" data-id="${id}">${icon("calendar", 18)} Add to plan</button>`;
  const ks = Array.from({ length: 12 }, (_, i) => planShift(now, i));
  return `<div class="pbox open"><div class="prow"><b>${cur ? "Move to" : "Add to plan"}</b><span class="muted small">${ks[0].slice(0, 4)}${ks[11].slice(0, 4) !== ks[0].slice(0, 4) ? ` · ${ks[11].slice(0, 4)}` : ""}</span></div>
    <div class="mpick">${ks.map((k) => `<button class="${cur === k ? "on" : ""}" data-action="planSet" data-id="${id}" data-k="${k}" title="${planLabel(k)}">${planMonth(k).slice(0, 3)}${k.slice(0, 4) !== now.slice(0, 4) ? `<small>${k.slice(2, 4)}</small>` : ""}</button>`).join("")}</div>
    <button class="btn wide ${cur === "someday" ? "on" : ""}" data-action="planSet" data-id="${id}" data-k="someday">Someday</button>
    <button class="btn link small" data-action="planPickClose">Cancel</button>
    ${m ? "" : `<p class="muted small">It is also added to your watchlist.</p>`}</div>`;
}

// Home: this month's plan, and the question about last month's leftovers
const planAskKey = () => `plan-asked-${planKey()}`;
const planLeftovers = () => planned().filter((m) => m.plan !== "someday" && m.plan < planKey() && !planSeen(m));
function planHomeHtml() {
  const k = planKey(), items = planItems(k);
  let ask = "";
  const old = planLeftovers();
  let asked = false; try { asked = !!localStorage.getItem(planAskKey()); } catch {}
  if (old.length && !asked) {
    const from = [...new Set(old.map((m) => m.plan))].sort();
    const fromText = from.length === 1 ? `${planMonth(from[0])}'s plan` : "earlier months' plans";
    ask = `<div class="notice small pask"><b>${old.length} ${old.length === 1 ? "movie" : "movies"} from ${fromText} ${old.length === 1 ? "was" : "were"} not seen.</b> Move ${old.length === 1 ? "it" : "them"} to ${planMonth(k)}?
      <span class="pbtns"><button class="btn small primary" data-action="planMoveOld">Move ${old.length === 1 ? "" : "all "}to ${planMonth(k)}</button><button class="btn small" data-action="planChoose" data-k="${from[from.length - 1]}">Choose…</button><button class="btn small" data-action="planLeave">Leave</button></span></div>`;
  }
  if (!items.length) return { ask, sec: "" };
  const seen = items.filter(planSeen), left = items.filter((m) => !planSeen(m));
  const daysLeft = Math.ceil((new Date(+k.slice(0, 4), +k.slice(5), 1) - Date.now()) / DAY);
  const sec = `<section class="hsec">
    <h2>${icon("calendar", 18)} ${planMonth(k)}'s plan <button class="btn link small" data-action="planGo" data-k="${k}">Open plan</button></h2>
    <p class="pnum"><b>${seen.length}</b> of ${items.length} seen <span class="muted small">· ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left</span></p>
    <div class="bar big"><span style="width:${Math.round((seen.length / items.length) * 100)}%"></span></div>
    ${left.length ? `<ul class="hlist">${left.map((m) => `<li data-action="open" data-kind="movie" data-id="${m.tmdbId}"><b>${esc(titleOf(m))}</b> <span class="muted">${esc([m.runtime && fmtDuration(m.runtime), planWhere(m)].filter(Boolean).join(" · "))}</span></li>`).join("")}</ul>` : `<p class="good small">All seen!</p>`}
  </section>`;
  return { ask, sec };
}

document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-action^='plan']");
  if (!t || t.dataset.action === "planOpen" && planDrag.justDropped) return;
  const a = t.dataset.action, id = t.dataset.id, k = t.dataset.k;
  switch (a) {
    case "planYear": planState.year = Number(t.dataset.y); return render();
    case "planOpen": planState.month = k; planState.q = ""; planState.local = []; planState.tmdb = null; window.scrollTo(0, 0); return render();
    case "planBack": planState.year = planState.month && planState.month !== "someday" ? +planState.month.slice(0, 4) : planState.year; planState.month = null; window.scrollTo(0, 0); return render();
    case "planGo": case "planChoose":
      if (a === "planChoose") { try { localStorage.setItem(planAskKey(), "1"); } catch {} }
      state.mode = "movie"; localStorage.setItem("mode", "movie"); state.view = "list"; state.tab.movie = "plan"; localStorage.setItem("tab-movie", "plan");
      clearSearch(); planState.month = k; planState.q = ""; window.scrollTo(0, 0); return render();
    case "planMove": e.stopPropagation(); return setPlan(id, k);
    case "planRemove": e.stopPropagation(); return setPlan(id, null);
    case "planAdd": {
      const key = planState.month;
      planState.q = ""; planState.local = []; planState.tmdb = null;
      const q = $("#planQ"); if (q) q.value = "";
      await setPlan(id, key);
      return render();
    }
    case "planPick": planState.pickFor = id; return render();
    case "planPickClose": planState.pickFor = null; return render();
    case "planSet": planState.pickFor = null; await setPlan(id, k); return render();
    case "planMoveOld": {
      const old = planLeftovers(), to = planKey();
      try { localStorage.setItem(planAskKey(), "1"); } catch {}
      await Promise.all(old.map((m) => save("movie", "mine", m.tmdbId, { plan: to })));
      toast(`${old.length} ${old.length === 1 ? "movie" : "movies"} moved to ${planLabel(to)}`);
      return render();
    }
    case "planLeave": try { localStorage.setItem(planAskKey(), "1"); } catch {} return render();
  }
});

// Drag and drop between months in the year view. Mouse: press and move. Touch: hold a moment, then drag
// (a quick swipe still scrolls the page). A copy of the title follows the finger; the month under it lights up.
const planDrag = { id: null, ghost: null, over: null, timer: null, start: null, active: false, justDropped: false, scroll: null };
function planDragStart(li, x, y) {
  planDrag.active = true;
  li.classList.add("dragging");
  const g = document.createElement("div");
  g.className = "pghost"; g.textContent = li.textContent.trim();
  document.body.appendChild(g); planDrag.ghost = g;
  document.body.classList.add("pdragging");
  if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
  planDragMove(x, y);
}
function planDragMove(x, y) {
  const g = planDrag.ghost; if (!g) return;
  g.style.left = x + "px"; g.style.top = y + "px";
  g.hidden = true; const el = document.elementFromPoint(x, y); g.hidden = false;
  const card = el?.closest?.("[data-drop]");
  if (planDrag.over !== card) { planDrag.over?.classList.remove("over"); card?.classList.add("over"); planDrag.over = card; }
  // Scroll the page when you drag near the top or bottom edge
  const edge = 70, h = window.innerHeight;
  const v = y < edge ? -Math.ceil((edge - y) / 6) : y > h - edge ? Math.ceil((y - (h - edge)) / 6) : 0;
  clearInterval(planDrag.scroll); planDrag.scroll = v ? setInterval(() => { window.scrollBy(0, v); }, 16) : null;
}
function planDragEnd(drop) {
  clearTimeout(planDrag.timer); clearInterval(planDrag.scroll);
  const { id, over, active } = planDrag;
  planDrag.ghost?.remove();
  document.querySelectorAll("[data-pdrag].dragging").forEach((e) => e.classList.remove("dragging"));
  over?.classList.remove("over");
  document.body.classList.remove("pdragging");
  Object.assign(planDrag, { id: null, ghost: null, over: null, timer: null, start: null, active: false, scroll: null });
  if (!active) return;
  // The click that follows a drop must not open the month
  planDrag.justDropped = true; setTimeout(() => { planDrag.justDropped = false; }, 350);
  if (drop && over && id) {
    const m = myMovie(id);
    if (m && m.plan !== over.dataset.drop) setPlan(id, over.dataset.drop);
  }
}
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse" || e.button !== 0) return;
  const li = e.target.closest?.("[data-pdrag]"); if (!li) return;
  e.preventDefault(); // no text selection while dragging
  planDrag.id = li.dataset.pdrag; planDrag.start = [e.clientX, e.clientY];
  const move = (ev) => {
    if (!planDrag.active) { if (Math.hypot(ev.clientX - planDrag.start[0], ev.clientY - planDrag.start[1]) < 6) return; planDragStart(li, ev.clientX, ev.clientY); }
    planDragMove(ev.clientX, ev.clientY);
  };
  const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); planDragEnd(true); };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
});
document.addEventListener("touchstart", (e) => {
  const li = e.target.closest?.("[data-pdrag]"); if (!li || e.touches.length > 1) return;
  const p = e.touches[0];
  planDrag.id = li.dataset.pdrag; planDrag.start = [p.clientX, p.clientY];
  planDrag.timer = setTimeout(() => planDragStart(li, planDrag.start[0], planDrag.start[1]), 350);
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (!planDrag.id) return;
  const p = e.touches[0];
  if (!planDrag.active) {
    // Moved before the hold was done: it is a scroll, not a drag
    if (Math.hypot(p.clientX - planDrag.start[0], p.clientY - planDrag.start[1]) > 8) { clearTimeout(planDrag.timer); planDrag.id = null; }
    return;
  }
  e.preventDefault();
  planDrag.start = [p.clientX, p.clientY];
  planDragMove(p.clientX, p.clientY);
}, { passive: false });
document.addEventListener("touchend", (e) => { if (planDrag.active) e.preventDefault(); if (planDrag.id) planDragEnd(true); }, { passive: false });
document.addEventListener("touchcancel", () => { if (planDrag.id) planDragEnd(false); });
document.addEventListener("contextmenu", (e) => { if (e.target.closest?.("[data-pdrag]")) e.preventDefault(); });

function readShortForm() {
  const v = (id) => ($("#" + id)?.value || "").trim();
  let where = v("shWhere");
  if (where === "__new") where = v("shWhereNew");
  const runtime = Number(v("shLen")), rating = Number(v("shRating"));
  return {
    title: v("shTitle"), date: v("shDate"), runtime: runtime > 0 ? Math.round(runtime) : null, year: v("shYear") || null, country: v("shCountry") || null,
    where: where || null, rating: rating || null, note: v("shNote") || null, comment: v("shComment") || null, tmdbId: Number(v("shTmdb")) || null,
  };
}

// Save one short. A viewing of the same title within a few days is the same viewing: it is filled in, not added twice.
// Titles are compared without case and punctuation, and also against other titles of the same short
// (a short from Letterboxd has its English title, the same one in your sheet often its Swedish title).
const titleKey = (t) => (t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
async function putShort(s, replaceId, altTitles = []) {
  const keys = new Set([s.title, ...altTitles].map(titleKey).filter(Boolean));
  const near = state.shorts.find((x) => x._id !== replaceId && keys.has(titleKey(x.title))
    && Math.abs(new Date(x.date) - new Date(s.date)) <= 3 * DAY);
  const clean = Object.fromEntries(Object.entries(s).filter(([, v]) => v != null && v !== ""));
  if (near && !replaceId) {
    const fill = Object.fromEntries(Object.entries(clean).filter(([k]) => near[k] == null || near[k] === ""));
    if (Object.keys(fill).length) await updateDoc(shortsRef(near._id), fill);
    return near._id;
  }
  const id = replaceId || shortId(s.title, s.date);
  await setDoc(shortsRef(id), { ...clean, addedAt: Date.now() });
  return id;
}

// The log folds open and shut; the app remembers which on this device
document.addEventListener("toggle", (e) => {
  const key = { shortLog: ["logOpen", "shorts-log-open"], shortYears: ["yearsOpen", "shorts-years-open"] }[e.target.id];
  if (!key) return;
  shortsState[key[0]] = e.target.open;
  try { localStorage.setItem(key[1], e.target.open ? "1" : "0"); } catch {}
}, true);
document.addEventListener("change", (e) => {
  if (e.target.id === "shWhere") { const n = $("#shWhereNew"); n.hidden = e.target.value !== "__new"; if (!n.hidden) n.focus(); }
});

document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-action^='short']");
  if (!t) return;
  const a = t.dataset.action;
  try {
    switch (a) {
      case "shortScope": shortsState.scope = t.dataset.s; try { localStorage.setItem("shorts-scope", t.dataset.s); } catch {} return render();
      case "shortYear": shortsState.year = t.dataset.y ? Number(t.dataset.y) : null; return render();
      case "shortNew": shortsState.edit = "new"; shortsState.results = null; render(); return $("#shTitle")?.focus();
      case "shortEdit": shortsState.edit = t.dataset.sid; shortsState.results = null; render(); return $(".short-form")?.scrollIntoView({ block: "start", behavior: "smooth" });
      case "shortCancel": shortsState.edit = null; shortsState.results = null; return render();
      case "shortFind": {
        const q = ($("#shTitle")?.value || "").trim();
        if (!q) return toast("Write a title first");
        const keep = readShortForm();
        const r = await tmdb("/search/movie", { query: q });
        shortsState.results = (r.results || []).slice(0, 6);
        render();
        const s = shortsState.edit === "new" ? null : state.shorts.find((x) => x._id === shortsState.edit);
        // keep what you had typed
        for (const [id, k] of [["shTitle", "title"], ["shDate", "date"], ["shLen", "runtime"], ["shYear", "year"], ["shCountry", "country"], ["shNote", "note"], ["shComment", "comment"]]) if ($("#" + id) && keep[k] != null) $("#" + id).value = keep[k];
        void s; return;
      }
      case "shortPick": {
        const d = await tmdb(`/movie/${t.dataset.id}`, { language: "en-US" });
        const set = (id, v) => { if ($("#" + id) && v != null && v !== "") $("#" + id).value = v; };
        set("shTitle", d.title); set("shYear", (d.release_date || "").slice(0, 4)); set("shLen", d.runtime || "");
        set("shCountry", d.production_countries?.[0] ? shortCountry(d.production_countries[0].iso_3166_1) : ""); set("shTmdb", d.id);
        shortsState.results = null; t.closest("ul")?.remove();
        return;
      }
      case "shortSave": {
        const s = readShortForm();
        if (!s.title) return toast("The short needs a title");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) return toast("Write the date as YYYY-MM-DD");
        const old = shortsState.edit !== "new" ? shortsState.edit : null;
        const newId = old && shortId(s.title, s.date) !== old ? null : old;
        if (old && !newId) await deleteDoc(shortsRef(old)); // title or date changed: the id follows them
        await putShort(s, newId || (old ? shortId(s.title, s.date) : null));
        shortsState.edit = null; shortsState.results = null;
        toast(`Saved: ${s.title}`); return render();
      }
      case "shortDelete": {
        const s = state.shorts.find((x) => x._id === shortsState.edit);
        if (!s || !confirm(`Delete ${s.title} (${fmtDate(s.date)}) from Shorts?`)) return;
        await deleteDoc(shortsRef(s._id));
        shortsState.edit = null; toast("Deleted"); return render();
      }
      case "shortMove": return moveToShorts(t.dataset.id);
      case "shortMoveAll": {
        const all = shortLookingMovies();
        if (!confirm(`Move all ${all.length} to Shorts? They are removed from your movies. A short you already have (same title or original title, within 3 days) is filled in, not added twice.`)) return;
        t.disabled = true;
        for (const [i, m] of all.entries()) { t.textContent = `Moving ${i + 1} of ${all.length}…`; await moveToShorts(m.tmdbId, false); await new Promise((r) => setTimeout(r, 300)); }
        toast(`${all.length} moved to Shorts`); return;
      }
      case "shortKeep": return updateDoc(ref("movie", "mine", t.dataset.id), { notShort: true });
      case "shortsImport": {
        const items = imp.shorts; imp.shorts = null;
        let n = 0;
        for (const it of items) { await putShort(it); n++; }
        toast(`${n} shorts imported`); imp.shortsDone = n; return renderImport();
      }
    }
  } catch (err) { toast("Could not save: " + err.message); }
});

// A movie that is really a short: every viewing becomes a short, and the movie leaves your movie list
async function moveToShorts(id, ask = true) {
  const m = get("movie", "mine", String(id)) || list("movie", "mine").find((x) => String(x.tmdbId) === String(id));
  if (!m) return;
  if (ask && !confirm(`Move ${m.title} to Shorts? It is removed from your movies, so it no longer counts in your movie statistics.`)) return;
  const vs = viewDates(m).length ? viewingsOf(m) : [{ date: todayISO(), r: m.myRating, where: m.where, note: m.note, review: m.review }];
  const country = m.country ? shortCountry(m.country) : null;
  for (const v of vs) {
    await putShort({ title: m.title, date: v.date, runtime: m.runtime || null, year: yearNum(m) ? String(yearNum(m)) : null, country,
      where: v.where || null, rating: v.r || null, note: v.note || null, comment: v.review || null, tmdbId: m.tmdbId }, null, [m.originalTitle]);
  }
  await deleteDoc(ref("movie", "mine", m.tmdbId));
  if (state.open?.kind === "movie" && String(state.open.id) === String(m.tmdbId)) closeSheet();
  if (ask) toast(`${m.title} moved to Shorts`);
}

// ---------- Exports ----------
// "New since": viewings dated after the date you choose (by default, the day you last exported that way).
// "Everything": all viewings, each with its own rating, place, note and comment.
const EXPORT_START = "2026-11-26"; // the day your sheet and Letterboxd were imported
const lastExport = (k) => state.users[state.user.uid]?.exports?.[k] || EXPORT_START;
// Each exported viewing is remembered on the movie (exported.sheet / exported.lb), so "New" never repeats
// a viewing and never misses one logged later the same day. Viewings before the date are left out.
function exportRows(from, k) {
  const rows = [];
  for (const m of list("movie", "mine")) {
    if (m.status !== "seen") continue;
    const done = new Set(k ? m.exported?.[k] || [] : []);
    viewingsOf(m).forEach((v, i) => {
      if (from && (v.date < from || done.has(v.date))) return;
      rows.push({ m, v, date: v.date, rewatch: i > 0 });
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.m.title.localeCompare(b.m.title));
}
// Your sheet uses IMDb's genre names and short country names
const IMDB_GENRE = { "Science Fiction": "Sci-Fi", "TV Movie": "", "Music": "Music" };
const SHEET_COUNTRY = { US: "USA", GB: "UK" };
const longDate = (d) => { const x = new Date(d + "T12:00:00"); return `${x.getDate()} ${x.toLocaleDateString("en-GB", { month: "long" })} ${x.getFullYear()}`; };
const hmm = (min) => (min ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}` : "");
function sheetLines(rows) {
  const clean = (v) => String(v ?? "").replace(/[\t\n\r]+/g, " ").trim();
  return rows.map(({ m, v, date }) => {
    const g = (m.genres || []).map((x) => IMDB_GENRE[x] ?? x).filter(Boolean).slice(0, 3);
    return [m.title, SHEET_COUNTRY[m.country] || (m.country ? countryName(m.country) : ""), yearShown(m), g[0], g[1], g[2], hmm(m.runtime),
      v.where, longDate(date), v.r ? Math.round(v.r * 2) : "", v.note].map(clean).join("\t");
  });
}
function letterboxdCsv(rows) {
  const q = (v) => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = "Title,Year,tmdbID,WatchedDate,Rating,Rewatch,Review";
  return [head, ...rows.map(({ m, v, date, rewatch }) => {
    const review = [v.note, v.review].filter(Boolean).join("\n\n");
    return [m.title, yearShown(m), m.tmdbId, date, v.r || "", rewatch ? "true" : "false", review].map(q).join(",");
  })].join("\n");
}
function saveFile(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportsHtml() {
  const box = (k, title, text) => {
    const from = lastExport(k), n = exportRows(from, k).length;
    return `<div class="exp"><h4>${title}</h4><p class="muted small">${text}</p>
      <div class="exp-row"><label class="small">From <input type="date" id="expFrom-${k}" value="${from}"></label>
        <button class="btn small" data-action="export" data-k="${k}" data-full="">${icon("download", 16)} New (${n})</button>
        <button class="btn small" data-action="export" data-k="${k}" data-full="1">Everything</button></div></div>`;
  };
  return `<h3>Export movies</h3>
    ${box("sheet", "To your sheet (Sett)", "Copies the rows so you can paste them under the last row in the tab Sett, and saves them as a file too. Note goes in Kommentar. Rating is stars × 2.")}
    ${box("lb", "To Letterboxd", "A file for Letterboxd: Settings → Import &amp; Export → Import your data. Dates, ratings and rewatches go to your diary; Note and Comment become the review.")}
    <p class="muted small">"New" exports viewings from the date shown that have not been exported that way before (the number in brackets), and moves the date to the latest one exported. "Everything" is a full copy, for backup, and changes nothing.</p>`;
}
// Export sits in Settings, next to Import. Drawn when Settings opens and after an export.
function renderExport() { const el = $("#exportBox"); if (el && state.user) el.innerHTML = exportsHtml(); }
document.addEventListener("change", (e) => {
  const k = e.target.id?.startsWith("expFrom-") && e.target.id.slice(8);
  if (!k) return;
  const btn = document.querySelector(`[data-action=export][data-k="${k}"][data-full=""]`);
  if (btn) btn.innerHTML = `${icon("download", 16)} New (${exportRows(e.target.value || EXPORT_START, k).length})`;
});
async function doExport(k, full) {
  const from = full ? null : ($(`#expFrom-${k}`)?.value || lastExport(k));
  const rows = exportRows(from, full ? null : k);
  if (!rows.length) return toast("Nothing new to export");
  const stamp = todayISO();
  if (k === "sheet") {
    const text = sheetLines(rows).join("\n");
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch {}
    saveFile(`sett-${full ? "all" : "new"}-${stamp}.tsv`, text, "text/tab-separated-values");
    toast(`${rows.length} rows ${copied ? "copied – paste them in Sett" : "saved as a file"}`);
  } else {
    saveFile(`letterboxd-${full ? "all" : "new"}-${stamp}.csv`, letterboxdCsv(rows), "text/csv");
    toast(`${rows.length} viewings saved for Letterboxd`);
  }
  if (!full) {
    const byMovie = new Map();
    for (const r of rows) byMovie.set(r.m.tmdbId, [...(byMovie.get(r.m.tmdbId) || r.m.exported?.[k] || []), r.date]);
    await Promise.all([...byMovie].map(([id, dates]) => updateDoc(ref("movie", "mine", id), { [`exported.${k}`]: [...new Set(dates)].sort() }).catch(() => {})));
    const latest = rows[rows.length - 1].date;
    await updateDoc(doc(db, "users", state.user.uid), { [`exports.${k}`]: latest > lastExport(k) ? latest : lastExport(k) }).catch(() => {});
    setTimeout(renderExport, 300);
  }
}

// Applies a details file from Claude (runtime, genres, country, directors, viewing dates). No searching.
async function applyDetails(items) {
  Object.assign(imp, { phase: "applying", done: 0, total: items.length, applied: 0 });
  renderImport();
  await runInParallel(items, async (d) => {
    const dk = d.kind || "movie";
    const m = get(dk, "mine", d.id);
    if (m && dk === "tv") {
      if (d.myInterest != null && m.myInterest == null) { await updateDoc(ref("tv", "mine", d.id), { myInterest: d.myInterest }).catch(() => {}); imp.applied++; }
      return;
    }
    if (!m) return;
    const patch = {};
    if (d.runtime && !m.runtime) patch.runtime = d.runtime;
    if (d.genres?.length && !m.genres?.length) patch.genres = d.genres;
    if (d.directors?.length && !m.directors?.length) patch.directors = d.directors;
    if (d.country && !m.country) patch.country = d.country;
    if (d.firstShown && !m.firstShown) patch.firstShown = d.firstShown;
    if (d.voteCount != null && m.voteCount !== d.voteCount) { patch.voteCount = d.voteCount; if (d.rating) patch.rating = d.rating; }
    if (d.keywords && !m.keywords) patch.keywords = d.keywords;
    if (d.myInterest != null && m.myInterest == null && m.status === "want") patch.myInterest = d.myInterest;
    if (d.originalLanguage && !m.originalLanguage) patch.originalLanguage = d.originalLanguage;
    if (d.views?.length && m.status === "seen" && JSON.stringify(m.views || []) !== JSON.stringify(d.views)) {
      patch.views = d.views;
      patch.seenAt = new Date(d.views[d.views.length - 1] + "T12:00:00").getTime();
    }
    if (Object.keys(patch).length) {
      try { await updateDoc(ref("movie", "mine", d.id), patch); imp.applied++; } catch (err) { console.warn(err); }
    }
  }, 3);
  imp.phase = "applied";
  renderImport();
  toast("Details saved");
}

const todayISO = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD in your time zone
const lastView = (m) => (m.views?.length ? m.views[m.views.length - 1] : m.seenAt ? new Date(m.seenAt).toLocaleDateString("sv-SE") : null);
// Next festival number this year, e.g. GFF2026#21 when GFF2026#20 is the highest so far
function nextGffNote() {
  const y = new Date().getFullYear();
  const nums = list("movie", "mine").map((m) => new RegExp(`gff\\s*${y}\\s*#\\s*(\\d+)`, "i").exec(m.note || "")).filter(Boolean).map((r) => Number(r[1]));
  return `GFF${y}#${nums.length ? Math.max(...nums) + 1 : 1}`;
}

function clearSearch() {
  state.gq = ""; state.searchOpen = false; state.gres = { movie: null, tv: null, loading: false };
  const input = $("#gsearch"); if (input) input.value = "";
}
// Where things wait for your vote: Watchlist → Our stuff → Waiting for me
function goToPending(kind) {
  state.tab[kind] = "watchlist";
  localStorage.setItem(`tab-${kind}`, "watchlist");
  state.scope[kind].watchlist = "ours";
  state.ourFilter[kind] = "pending";
}

// ---------- Backup ----------
// Everything this account can see, as one JSON file. Nothing leaves the device except as the download.
function downloadBackup() {
  const uid = state.user.uid;
  const data = {
    kind: "serielistan-backup",
    version: 1,
    created: new Date().toISOString(),
    appVersion: APP_VERSION,
    user: { uid, email: state.user.email, name: myName(), ...state.users[uid] },
    settings: state.settings,
    mine: { shows: list("tv", "mine"), movies: list("movie", "mine"), shorts: state.shorts.map(({ _id, ...s }) => ({ id: _id, ...s })) },
    ours: { shows: list("tv", "ours"), movies: list("movie", "ours") },
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `serielistan-backup-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  const n = data.mine.shows.length + data.mine.movies.length;
  toast(`Backup saved: ${n} of your own series and movies, ${data.ours.shows.length + data.ours.movies.length} shared`);
}

// ---------- Labels ----------
// Labels (tags) belong to your own lists. They can be added per item and renamed or removed everywhere.
const allTags = () => {
  const count = {};
  for (const kind of KINDS) for (const x of list(kind, "mine")) for (const t of x.tags || []) count[t] = (count[t] || 0) + 1;
  return Object.entries(count).sort((a, b) => a[0].localeCompare(b[0]));
};
let labelsOpen = false;
function labelsSection(kind, mine) {
  const tags = mine.tags || [];
  const known = allTags().map(([t]) => t);
  const choices = [...new Set([...tags, ...known])].sort((a, b) => a.localeCompare(b));
  const head = `<button class="lfold ${labelsOpen ? "open" : ""}" data-action="labelsFold" aria-expanded="${labelsOpen}"><h3>Labels</h3></button>`;
  if (!labelsOpen) return `
        <section class="lsec">
          ${head}
          ${tags.length ? `<div class="chips">${[...tags].sort((a, b) => a.localeCompare(b)).map((t) => `<button class="chip small on" data-action="labelsFold">✓ ${esc(t)}</button>`).join("")}</div>` : ""}
        </section>`;
  return `
        <section class="lsec">
          ${head}
          ${choices.length ? `<div class="chips">${choices.map((t) => `<button class="chip small ${tags.includes(t) ? "on" : ""}" data-action="toggleTag" data-k="${esc(t)}">${tags.includes(t) ? "✓ " : ""}${esc(t)}</button>`).join("")}</div>` : ""}
          <button class="btn link small" data-action="newTag">＋ New label</button>
        </section>`;
}
async function renameTag(from, to) {
  for (const kind of KINDS) {
    for (const x of list(kind, "mine").filter((y) => y.tags?.includes(from))) {
      const next = [...new Set(x.tags.map((t) => (t === from ? to : t)).filter(Boolean))];
      await updateDoc(ref(kind, "mine", x.tmdbId), { tags: next }).catch(() => {});
    }
  }
  for (const k of KINDS) if (state.filters[k].tag === from) state.filters[k].tag = to || null;
}

// ---------- Dropdowns ----------
document.addEventListener("change", (e) => {
  const t = e.target.closest("[data-change]");
  if (!t) return;
  if (t.tagName === "SELECT") t.blur(); // a choice is made: let the page show the result right away
  const f = state.filters[state.mode];
  if (t.dataset.change === "sort") { f.sort = t.value; if (f.sort === "random") shuffleKey.clear(); }
  if (t.dataset.change === "tagFilter") f.tag = t.value || null;
  if (t.dataset.change === "watchedTag") f.watchedTag = t.value || null;
  if (t.dataset.change === "lang") f.lang = t.value;
  if (t.dataset.change === "interest") f.interest = t.value;
  if (t.dataset.change === "genre" || t.dataset.change === "watchedGenre") {
    const key = t.dataset.change === "genre" ? "genres" : "watchedGenres";
    const gs = [...(f[key] || [])];
    gs[Number(t.dataset.i)] = t.value || null;
    if (!gs[0]) gs.length = 0; // clearing the first genre clears both
    f[key] = gs;
  }
  f.limit = 60;
  render();
});

// ---------- Clicks ----------
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-action]");
  if (!t) return;
  const a = t.dataset.action;
  if (["advance", "add", "skip", "star"].includes(a)) e.stopPropagation();
  if (t.tagName === "A" && t.getAttribute("href") === "#") e.preventDefault();
  const kind = t.dataset.kind || state.open?.kind || state.mode;
  const id = t.dataset.id || state.open?.id;
  const uid = state.user?.uid;
  const f = state.filters[state.mode];
  // On the Help me pick page the choices belong to the kind picked there (movie or series), not the open part
  const pickKind = state.view === "pick" ? state.pickKind : state.mode;
  const p = state.pick[pickKind];
  const scopeHere = () => state.scope[state.mode][state.tab[state.mode] === "watched" ? "watched" : "watchlist"];

  switch (a) {
    case "login": {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      try { await signInWithPopup(auth, provider); }
      catch (err) {
        if (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment") return signInWithRedirect(auth, provider);
        if (err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") renderLogin(err.message);
      }
      return;
    }
    case "logout": if (settingsOpen) history.back(); return signOut(auth);
    case "menu": state.moreOpen = false; render(); return openSettings();
    case "toggleService": {
      const pid = Number(t.dataset.pid), r = t.dataset.r || CONFIG.region;
      const me = sharedSettings();
      let patch;
      if (r === CONFIG.region) {
        const cur = me.services || [];
        patch = { services: cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid] };
      } else {
        const cur = me.foreign || [];
        const has = cur.some((x) => x.r === r && x.id === pid);
        const pr = (regionServices[r] || []).find?.((x) => x.id === pid);
        patch = { foreign: has ? cur.filter((x) => !(x.r === r && x.id === pid)) : [...cur, { r, id: pid, name: pr?.name || "?", logo: pr?.logo || null }] };
      }
      state.settings = { ...me, ...patch };
      renderSettings();
      if (state.settingsOk) await setDoc(doc(db, "settings", "shared"), { ...me, ...patch }, { merge: true }).catch((err) => toast("Could not save: " + err.message));
      else await updateDoc(doc(db, "users", uid), patch).catch((err) => toast("Could not save: " + err.message));
      // A new foreign service means stored streaming info must be fetched again.
      if (patch.foreign) { inBackground(refreshStale); toast("Updating streaming info…"); }
      return;
    }
    case "svcRegion": svcRegion = t.dataset.r; loadRegionServices(svcRegion); return renderSettings();
    case "backup": return downloadBackup();
    case "importStart": return runImport();
    case "importApply": return applyImport();
    case "importReset": Object.assign(imp, { items: null, details: null, shorts: null, shortsDone: 0, fixes: null, fixesDone: null, fixesFailed: 0, phase: "idle", plan: null }); return renderImport();
    case "useGffNumber": { const el = $("#noteText"); if (el) { el.value = nextGffNote(); el.focus(); } t.remove(); return; }
    case "saveReview": {
      const text = $("#reviewText")?.value.trim() || "";
      const sel = $("#whereSel")?.value || "";
      const where = (sel === "__new" ? $("#whereText")?.value : sel)?.trim() || "";
      const date = ($("#seenDate")?.value || "").trim();
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + "T12:00:00")) || date > todayISO())) {
        return toast("Write the date as YYYY-MM-DD, for example 2026-01-25");
      }
      const note = $("#noteText")?.value.trim() || "";
      const patch = { review: text || deleteField(), where: where || deleteField(), note: note || deleteField() };
      if (date) {
        // The date belongs to the latest viewing
        const m = get("movie", "mine", id);
        const views = m.views?.length ? [...m.views] : [];
        if (views.length) views[views.length - 1] = date; else views.push(date);
        patch.views = views.sort();
        patch.seenAt = new Date(patch.views[patch.views.length - 1] + "T12:00:00").getTime();
      }
      await save("movie", "mine", id, patch);
      return toast("Saved");
    }
    case "renameTag": {
      const from = t.dataset.k;
      const to = prompt(`Rename the label “${from}” to:`, from)?.trim();
      if (!to || to === from) return;
      await renameTag(from, to);
      return toast("Label renamed");
    }
    case "deleteTag": {
      const from = t.dataset.k;
      if (!confirm(`Remove the label “${from}” from everything? The series and movies stay in your lists.`)) return;
      await renameTag(from, null);
      return toast("Label removed");
    }

    // Navigation
    case "mode":
      if (state.mode === t.dataset.m && state.view === "list") return;
      state.mode = t.dataset.m;
      state.view = "list";
      localStorage.setItem("mode", state.mode);
      if (pendingVotes(state.mode).length) goToPending(state.mode); // straight to what waits for you
      $("#main").dataset.view = "";
      window.scrollTo(0, 0);
      return render();
    case "nav": {
      // A place in the menu: Series or Movies, and a tab
      const k = t.dataset.kind, tab = t.dataset.tab;
      state.mode = k; localStorage.setItem("mode", k);
      state.view = "list"; state.moreOpen = false; clearSearch();
      if (tab === "watchlist" && pendingVotes(k).length) goToPending(k);
      else { state.tab[k] = tab; localStorage.setItem(`tab-${k}`, tab); }
      $("#main").innerHTML = ""; $("#main").dataset.view = "";
      window.scrollTo(0, 0);
      return render();
    }
    case "navHome":
      state.view = "home"; state.moreOpen = false; clearSearch();
      window.scrollTo(0, 0);
      return render();
    case "homePending": {
      const k = t.dataset.kind;
      state.mode = k; localStorage.setItem("mode", k); state.view = "list"; goToPending(k);
      $("#main").dataset.view = "";
      window.scrollTo(0, 0);
      return render();
    }
    case "navPick":
      if (state.view !== "pick") state.pickKind = state.mode;
      state.view = "pick"; state.moreOpen = false; clearSearch();
      window.scrollTo(0, 0);
      return render();
    case "pickKind": state.pickKind = t.dataset.k; state.pick[state.pickKind].results = null; return render();
    case "pickScope": state.pickScope = t.dataset.s; state.pick[state.pickKind].results = null; return render();
    case "searchToggle": {
      state.searchOpen = !state.searchOpen;
      if (!state.searchOpen) clearSearch();
      render();
      if (state.searchOpen) setTimeout(() => $("#gsearch")?.focus(), 50);
      return;
    }
    case "moreToggle": state.moreOpen = !state.moreOpen; return render();
    case "star": {
      const x = get(kind, "ours", id);
      if (!x) return;
      if (x.stars?.[uid]) return save(kind, "ours", id, { [`stars.${uid}`]: deleteField() });
      if (!canStar(x)) return toast("Give it two thumbs first");
      if (myStars(kind).length >= MAX_STARS) { state.starDialog = { kind, id }; return render(); }
      return save(kind, "ours", id, { [`stars.${uid}`]: true }).then(() => toast("In Up next"));
    }
    case "starSwap": {
      const d = state.starDialog;
      state.starDialog = null;
      await save(d.kind, "ours", t.dataset.rm, { [`stars.${uid}`]: deleteField() });
      await save(d.kind, "ours", d.id, { [`stars.${uid}`]: true });
      return toast("Star moved");
    }
    case "starCancel": state.starDialog = null; return render();
    case "tab":
      if (t.dataset.tab === "watchlist" && pendingVotes(state.mode).length) {
        goToPending(state.mode);
        $("#main").innerHTML = ""; $("#main").dataset.view = "";
        window.scrollTo(0, 0);
        return render();
      }
      state.tab[state.mode] = t.dataset.tab;
      localStorage.setItem(`tab-${state.mode}`, t.dataset.tab);
      $("#main").innerHTML = "";
      $("#main").dataset.view = "";
      window.scrollTo(0, 0);
      return render();
    case "scope": {
      const tab = state.tab[state.mode] === "watched" ? "watched" : "watchlist";
      state.scope[state.mode][tab] = t.dataset.s;
      if (tab === "watchlist" && t.dataset.s === "ours" && pendingVotes(state.mode).length) state.ourFilter[state.mode] = "pending";
      state.pick[state.mode].results = null;
      $("#main").dataset.view = "";
      return render();
    }
    case "open": return openSheet(kind, id);
    case "close": return history.back();

    // Lists and filters
    case "sort": f.sort = t.dataset.k; f.limit = 60; return render();
    case "onServices": f.onServices = !f.onServices; f.limit = 60; return render();
    case "reshuffle": shuffleKey.clear(); return render();
    case "filtersToggle": state.filtersOpen = !state.filtersOpen; return render();
    case "bothFilter": f.both = !f.both; f.limit = 60; return render();
    case "tag": f.tag = f.tag === t.dataset.k ? null : t.dataset.k; f.limit = 60; return render();
    case "more": f.limit += 60; return render();
    case "watchedMore": state.watchedLimit += 60; return render();
    case "ourFilter": state.ourFilter[state.mode] = t.dataset.f; return render();
    case "pickOpen": p.open = true; return render();
    case "pickClose": p.open = false; p.results = null; return render();
    case "pickSet": p[t.dataset.k] = t.dataset.v; p.results = null; return render();
    case "pickDecade": { const v = t.dataset.v; p.decades = !v ? [] : p.decades.includes(v) ? p.decades.filter((d) => d !== v) : [...p.decades, v]; p.results = null; return render(); }
    case "pickMood": { const v = t.dataset.v; p.moods = !v ? [] : p.moods.includes(v) ? p.moods.filter((m) => m !== v) : [...p.moods, v]; p.results = null; return render(); }
    case "dismissNews": {
      for (const [k, x] of newOnServices().filter(([k2]) => t.dataset.kind === "all" || k2 === kind)) updateDoc(ref(k, "mine", x.tmdbId), { newOn: deleteField() }).catch(() => {});
      return;
    }
    case "myInterest": {
      const v = Number(t.dataset.v);
      return save(kind, "mine", id, { myInterest: v === 2 ? deleteField() : v }).then(() => toast(v === 0 ? "Hidden from your watchlist (still here if you search)" : v === 1 ? "Marked as Maybe" : "Yes please"));
    }
    case "pickToggle": p[t.dataset.k] = !p[t.dataset.k]; p.results = null; return render();
    case "pick": doPick(pickKind, t.dataset.scope || scopeHere()); return render();
    case "skip": p.skipped.add(Number(id)); saveSkipped(pickKind, p.skipped); return render();
    case "unskip": p.skipped.clear(); saveSkipped(pickKind, p.skipped); return render();

    // Adding and sharing
    case "add": t.disabled = true; return addMine(kind, id, String(state.preview?.tmdbId) === String(id) ? state.preview : null);
    case "suggest": return suggest(kind, id);
    case "watchingTogether": {
      // Straight into Our stuff as Watching: no suggestion, no vote. Counts as two thumbs from both.
      // Episodes are shared, so whoever adds it sets where you are, for both of you.
      const mine = get("tv", "mine", id);
      const base = mine || (String(state.preview?.tmdbId) === String(id) ? state.preview : null);
      if (!base || get("tv", "ours", id)) return;
      const others = members().filter((m) => m.uid !== uid);
      const keep = mine && (mine.status === "watching" || mine.status === "done") ? mine.progress : null;
      try {
        await setDoc(ref("tv", "ours", id), {
          ...baseData(base), status: "watching", progress: keep || { s: 0, e: 0 },
          interest: Object.fromEntries(members().map((m) => [m.uid, 2])),
          addedBy: uid, addedAt: Date.now(), updatedAt: Date.now(), lastEpAt: Date.now(),
          newFor: Object.fromEntries(others.map((m) => [m.uid, Date.now()])),
        });
        toast(keep ? "Watching together. Your episodes came along." : "Watching together. Mark where you are below.");
      } catch (err) { toast("Could not add: " + err.message); }
      return;
    }
    case "vote": {
      const v = Number(t.dataset.v);
      const cur = get(kind, "ours", id)?.interest?.[uid];
      const patch = { [`interest.${uid}`]: cur === v ? deleteField() : v };
      if (cur === v || v < 2) patch[`stars.${uid}`] = deleteField(); // a star needs two thumbs
      return save(kind, "ours", id, patch);
    }
    case "unshare": {
      const x = get(kind, "ours", id);
      if (!confirm(`Remove ${titleOf(x)} from Our stuff? The votes${kind === "tv" ? " and shared episodes" : ""} are removed too.`)) return;
      await deleteDoc(ref(kind, "ours", id));
      if (!get(kind, "mine", id)) history.back();
      return toast("Removed from Our stuff");
    }

    // Series
    case "advance": return advance(kind, t.dataset.scope, id);
    case "status": {
      const scope = t.dataset.scope, s = t.dataset.s;
      const show = get(kind, scope, id);
      const patch = { status: s };
      if (scope === "ours" && s !== "want") patch.stars = deleteField(); // started watching: stars are freed
      if (s === "done" && show.seasons?.length) {
        const last = [...seasonsOf(show)].reverse().find((x) => isAired(show, x.n, 1));
        if (last) {
          let e2 = last.eps;
          while (e2 > 1 && !isAired(show, last.n, e2)) e2--;
          patch.progress = { s: last.n, e: e2 };
        }
      }
      return save(kind, scope, id, patch);
    }
    case "season": state.sheetSeason = Number(t.dataset.n); return renderSheet();
    case "setEp": {
      const scope = t.dataset.scope;
      const s = Number(t.dataset.s), ep = Number(t.dataset.e);
      const show = get(kind, scope, id);
      let progress = { s, e: ep };
      // Tapping an episode that is already watched unmarks it and everything after it.
      if (isWatched(show, s, ep)) {
        if (ep > 1) progress = { s, e: ep - 1 };
        else {
          const prev = [...seasonsOf(show)].reverse().find((x) => x.n < s);
          progress = prev ? { s: prev.n, e: prev.eps } : { s: 0, e: 0 };
        }
      }
      const patch = { progress, lastEpAt: Date.now(), ...clearNew(scope, show) };
      if (show.status === "want" || show.status === "done") patch.status = "watching";
      if (scope === "ours" && show.status === "want") patch.stars = deleteField();
      return save(kind, scope, id, patch);
    }
    case "resetEp": return save(kind, t.dataset.scope, id, { progress: { s: 0, e: 0 } });

    // Movies
    case "seen": case "vAdd": return openViewing(id);
    case "vEdit": return openViewing(id, Number(t.dataset.i));
    case "seenAgain": {
      const m = get("movie", "mine", id);
      const views = [...(m.views?.length ? m.views : m.seenAt ? [new Date(m.seenAt).toLocaleDateString("sv-SE")] : []), todayISO()];
      return save("movie", "mine", id, { seenAt: Date.now(), views, rewatch: deleteField() }).then(() => toast(`Seen ${views.length} times`));
    }
    case "rewatch":
      return save("movie", "mine", id, { rewatch: t.dataset.v === "1" ? true : deleteField() })
        .then(() => toast(t.dataset.v === "1" ? "On your watchlist again. Your earlier viewing is kept." : "Removed from your watchlist"));
    case "unseen": {
      // Undo a logging: back to the watchlist, and everything you logged about the viewing is removed
      const m = get("movie", "mine", id);
      if (!confirm(`Mark ${m.title} as not seen? The date, rating, place, note and comment are removed.`)) return;
      return save("movie", "mine", id, { status: "want", seenAt: deleteField(), myRating: deleteField(), views: deleteField(), vinfo: deleteField(), where: deleteField(), note: deleteField(), review: deleteField() });
    }
    case "statsScope": statsState.scope = t.dataset.s; try { localStorage.setItem("stats-scope", t.dataset.s); } catch {} return render();
    case "dismissEps": {
      const patch = {};
      for (const pair of (t.dataset.ids || "").split(",").filter(Boolean)) { const [sid, key] = pair.split(":"); patch[`epsHidden.${sid}`] = key || true; }
      return updateDoc(doc(db, "users", uid), patch).catch((err) => toast("Could not save: " + err.message));
    }
    case "noPlace": statsState.noPlace = !statsState.noPlace; return render();
    case "goalOpen": goalOpen.key = goalOpen.key === t.dataset.k ? null : t.dataset.k; return render();
    case "goalsEdit": statsState.editGoals = !statsState.editGoals; return render();
    case "goalsSave": {
      const goals = {};
      document.querySelectorAll("[data-goal]").forEach((el) => { goals[el.dataset.goal] = Math.max(0, Math.min(999, Number(el.value) || 0)); });
      if (!goals.total) goals.total = GOAL_DEFAULTS.total;
      await updateDoc(doc(db, "users", uid), { goals }).catch((err) => toast("Could not save: " + err.message));
      statsState.editGoals = false; toast("Goals saved"); return render();
    }
    case "export": return doExport(t.dataset.k, !!t.dataset.full);
    case "statsYear": statsState.year = t.dataset.y ? Number(t.dataset.y) : null; return render();
    case "fixesApply": {
      const todo = imp.fixes.filter((_, i) => imp.fixKeep[i]);
      t.disabled = true; let n = 0, failed = 0;
      for (const f of todo) {
        t.textContent = `Fixing ${n + failed + 1} of ${todo.length}…`;
        try { if (await replaceMovie(f.from, f.to, false)) n++; } catch { failed++; }
        await new Promise((r) => setTimeout(r, 400)); // let the list catch up before the next one (two can point to the same movie)
      }
      imp.fixes = null; imp.fixesDone = n; imp.fixesFailed = failed; return renderImport();
    }
    case "importDetails": { const items = imp.details; imp.details = null; return applyDetails(items); }
    case "rate": {
      const n = Number(t.dataset.n);
      const cur = get("movie", "mine", id)?.myRating || 0;
      const next = cur === n ? n - 0.5 : cur === n - 0.5 ? 0 : n;
      return save("movie", "mine", id, { myRating: next || deleteField() });
    }
    case "seenTogether": {
      // From your own Watched: record that you saw it together (shared, so the other person gets it too)
      const mine = get("movie", "mine", id);
      const ours = get("movie", "ours", id);
      const when = mine.seenAt || Date.now();
      try {
        if (ours) await updateDoc(ref("movie", "ours", id), { status: "seen", seenAt: when, [`addedFor.${uid}`]: true, stars: deleteField() });
        else await setDoc(ref("movie", "ours", id), { ...baseData(mine), status: "seen", seenAt: when, interest: {}, suggestedBy: uid, suggestedAt: Date.now(), addedFor: { [uid]: true } });
        toast("Marked as watched together");
      } catch (err) { toast("Could not save: " + err.message); }
      return;
    }
    case "togetherSeen": {
      const now = Date.now();
      await save("movie", "ours", id, { status: "seen", seenAt: now, stars: deleteField() });
      return toast("Marked as watched together");
    }
    case "togetherUnseen": return save("movie", "ours", id, { status: "want", seenAt: deleteField() });

    // Labels on an item
    case "labelsFold": labelsOpen = !labelsOpen; return renderSheet();
    case "toggleTag": {
      const mine = get(kind, "mine", id);
      const tg = t.dataset.k;
      const tags = mine.tags || [];
      return save(kind, "mine", id, { tags: tags.includes(tg) ? tags.filter((x) => x !== tg) : [...tags, tg] });
    }
    case "newTag": {
      const tg = prompt("Name of the new label:")?.trim();
      if (!tg) return;
      const mine = get(kind, "mine", id);
      return save(kind, "mine", id, { tags: [...new Set([...(mine.tags || []), tg])] });
    }

    // Both
    case "refresh":
      try {
        const d = await K[kind].fetch(id);
        for (const scope of ["mine", "ours"]) if (get(kind, scope, id)) await updateDoc(ref(kind, scope, id), d);
        if (!get(kind, "mine", id) && !get(kind, "ours", id)) { state.preview = d; renderSheet(); }
        toast("Updated");
      } catch (err) { toast(err.message); }
      return;
    case "delete": {
      const x = get(kind, "mine", id);
      if (!confirm(`Remove ${titleOf(x)} from your list? This cannot be undone.`)) return;
      if (!get(kind, "ours", id)) history.back();
      await deleteDoc(ref(kind, "mine", id));
      return toast("Removed");
    }
  }
});

// ---------- Festival planner (GFF) ----------
// The program comes from gff/<year>.json, which a GitHub Action updates from the festival's site.
// Your planning (priorities, ruled-out screenings, pins, own blocks) is private: users/{uid}/festival/{year}.
// The locked schedule is shared: festivals/{year}. The person who starts planning owns it;
// the other only sees the schedule, and only once it has been locked.
const FEST_RAW = "https://raw.githubusercontent.com/kittykatten/serielistan/main/gff/";
const FEST_LOCAL = location.pathname.includes("/beta/") ? "../gff/" : "gff/";
const FDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FMON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const VENUE_COL = { Biopalatset: "#e5484d", Draken: "#8e6bd8", Roy: "#f0a43a", "Göta": "#d6669f", Capitol: "#3f8fd8",
  "Stora teatern": "#c9a227", Handels: "#6aa84f", Skeppet: "#2bb3a3", Home: "#8a8079" };
const VENUE_MORE = ["#7aa0c4", "#c47a7a", "#9ac47a", "#c4a87a", "#7ac4b8", "#b07ac4"];
// Travel in minutes, from your planning sheet. Home is where you watch online films.
const TRAVEL = { "Home|Draken": 45, "Home|Capitol": 45, "Home|Roy": 30, "Home|Göta": 30, "Home|Biopalatset": 30, "Home|Stora teatern": 30,
  "Home|Handels": 30, "Home|Skeppet": 30, "Biopalatset|Draken": 15, "Biopalatset|Roy": 15, "Biopalatset|Göta": 15, "Biopalatset|Capitol": 20,
  "Biopalatset|Stora teatern": 10, "Draken|Roy": 30, "Draken|Göta": 30, "Draken|Capitol": 30, "Draken|Stora teatern": 20, "Roy|Göta": 5,
  "Roy|Capitol": 20, "Roy|Stora teatern": 15, "Göta|Capitol": 25, "Göta|Stora teatern": 15, "Capitol|Stora teatern": 20,
  "Handels|Biopalatset": 15, "Skeppet|Biopalatset": 15, "Skeppet|Draken": 15, "Skeppet|Stora teatern": 10 };
const PRIO_COL = { 3: "#ff6b5b", 2: "#ffb36b", 1: "#5fd0c4", 0: "#6e6785" };
const fest = {
  list: [], year: null, prog: null, progErr: null, plan: null, shared: null, unsub: [],
  tab: localStorage.getItem("fest-tab") || "films", q: "", filter: "all", facets: [], group: "none", open: new Set(), closed: new Set(), tips: null, tipOpen: new Set(),
  sel: "", ownForm: false, synced: new Set(),
};
const festName = () => fest.list.find((f) => f.year === fest.year)?.name || `GFF ${fest.year}`;
const fDate = (iso) => { const d = new Date(iso + "T12:00:00"); return `${FDAYS[d.getDay()]} ${d.getDate()} ${FMON[d.getMonth()]}`; };
const fShort = (iso) => fDate(iso).replace(/ \w+$/, "");
const fAddDay = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };
const fMin = (t) => { const [h, m] = t.split(":").map(Number); return (h < 6 ? h + 24 : h) * 60 + m; };
const fStamp = (iso) => { const d = new Date(iso); return `${d.getDate()} ${FMON[d.getMonth()].toLowerCase()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fClock = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fDur = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const fTravel = (a, b) => (!a || !b || a === b ? 0 : TRAVEL[`${a}|${b}`] || TRAVEL[`${b}|${a}`] || (a === "Home" || b === "Home" ? 30 : 25));
const isOwnerOf = () => !fest.shared?.owner || fest.shared.owner === state.user?.uid;
const festFilms = () => (fest.prog?.films || []).filter((f) => !f.gone);
const filmByKey = (k) => (fest.prog?.films || []).find((f) => f.key === k);
const scrLive = (s) => !s.gone;
const isOnlineScr = (s) => s.v === "Online";
const prioOf = (f) => fest.plan?.p?.[f.key];
const isOut = (s) => !!fest.plan?.out?.[s.id];
const venueCol = (v) => {
  if (VENUE_COL[v]) return VENUE_COL[v];
  const all = [...new Set(festFilms().flatMap((f) => f.s.map((s) => s.v)))].filter((x) => !VENUE_COL[x]).sort();
  return VENUE_MORE[Math.max(0, all.indexOf(v)) % VENUE_MORE.length];
};
const planRef = () => doc(db, "users", state.user.uid, "festival", String(fest.year));
const sharedRef = () => doc(db, "festivals", String(fest.year));

// The days shown: the festival, the day before when there is a preview screening,
// and the day after when an online film released on the last day can still be watched.
function festDays() {
  const f = fest.list.find((x) => x.year === fest.year);
  if (!f) return [];
  const days = [];
  for (let d = f.start; d <= f.end; d = fAddDay(d, 1)) days.push(d);
  const all = festFilms().flatMap((x) => x.s.filter(scrLive));
  if (all.some((s) => s.day === fAddDay(f.start, -1))) days.unshift(fAddDay(f.start, -1));
  if (all.some((s) => isOnlineScr(s) && s.day === f.end)) days.push(fAddDay(f.end, 1));
  return days;
}

async function festInit() {
  try {
    const r = await fetch(FEST_LOCAL + "festivals.json", { cache: "no-cache" });
    fest.list = await r.json();
  } catch { fest.list = []; }
  if (!fest.list.length) return;
  const saved = Number(localStorage.getItem("fest-year"));
  festOpenYear(fest.list.some((f) => f.year === saved) ? saved : fest.list[fest.list.length - 1].year);
}
async function festOpenYear(year) {
  fest.unsub.forEach((u) => u()); fest.unsub = [];
  Object.assign(fest, { year, prog: null, progErr: null, plan: null, shared: null, sel: "" });
  localStorage.setItem("fest-year", year);
  festLoadProgram();
  fest.unsub.push(onSnapshot(planRef(), (s) => { fest.plan = s.exists() ? s.data() : {}; render(); }, () => { fest.plan = {}; fest.planErr = true; render(); }));
  fest.unsub.push(onSnapshot(sharedRef(), (s) => { fest.shared = s.exists() ? s.data() : {}; render(); }, () => { fest.shared = {}; render(); }));
  render();
}
// The newest program: straight from GitHub (updated within minutes), the copy next to the app if that fails
// When the GitHub Action last checked GFF (public API, no key), and whether it worked
async function festLoadRun() {
  try {
    const r = await fetch("https://api.github.com/repos/kittykatten/serielistan/actions/workflows/gff.yml/runs?status=completed&per_page=1");
    const run = (await r.json()).workflow_runs?.[0];
    if (run) { fest.run = { at: run.run_started_at || run.updated_at, ok: run.conclusion === "success" }; render(); }
  } catch { /* the line just stays out */ }
}
async function festLoadTips() {
  const y = fest.year;
  for (const url of [`${FEST_RAW}${y}-tips.json?t=${Math.floor(Date.now() / 60000)}`, `${FEST_LOCAL}${y}-tips.json`]) {
    try {
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) continue;
      const t = await r.json();
      if (fest.year !== y) return;
      fest.tips = t; render(); return;
    } catch { /* next */ }
  }
}
async function festLoadProgram() {
  festLoadRun();
  festLoadTips();
  const y = fest.year;
  for (const url of [`${FEST_RAW}${y}.json?t=${Math.floor(Date.now() / 60000)}`, `${FEST_LOCAL}${y}.json`]) {
    try {
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) continue;
      const p = await r.json();
      if (fest.year !== y) return;
      fest.prog = p; fest.progErr = null; render(); return;
    } catch { /* next */ }
  }
  fest.progErr = "The program could not be loaded"; render();
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && fest.year) festLoadProgram(); });

function festSave(patch) {
  return setDoc(planRef(), patch, { merge: true }).catch((err) => toast("Could not save: " + err.message));
}
async function festClaim() {
  if (fest.shared?.owner) return;
  await setDoc(sharedRef(), { owner: state.user.uid, locked: false }, { merge: true }).catch(() => {});
}

// ---------- What is new since you last looked ----------
function festNews() {
  const p = fest.plan || {}, prog = fest.prog;
  if (!prog || !p.ack) return null;
  const seenF = new Set(p.seenF || []);
  const newFilms = festFilms().filter((f) => !seenF.has(f.key));
  const changed = festFilms().flatMap((f) => f.s.filter((s) => (s.changed && s.changed > p.ack) || (s.gone && s.gone > p.ack)).map((s) => ({ f, s })));
  if (!newFilms.length && !changed.length) return null;
  return { newFilms, changed, since: p.ack };
}
const isNewFilm = (f) => !!fest.plan?.ack && !(fest.plan.seenF || []).includes(f.key);
function festAck() {
  return festSave({ ack: new Date().toISOString(), seenF: festFilms().map((f) => f.key) });
}

// ---------- Watchlist and thumbs ----------
// New festival films go to your Watchlist with the festival label. Thumbs you already gave a film
// become its first priority (Yes please 2, Maybe 1, No thanks 0); a priority you set changes your thumbs.
const THUMB_OF = { 3: 2, 2: 2, 1: 1, 0: 0 };
let festSyncing = false;
async function festSync() {
  if (festSyncing || !fest.prog || !fest.plan || fest.planErr || !isOwnerOf() || !state.loaded.movie.mine) return;
  const done = new Set(fest.plan.wl || []);
  const todo = festFilms().filter((f) => f.tmdb && !done.has(f.key) && !fest.synced.has(f.key));
  // First visit: nothing is new yet
  if (!fest.plan.ack) await festSave({ ack: new Date().toISOString(), seenF: festFilms().map((f) => f.key) });
  if (!todo.length) return;
  festSyncing = true;
  const label = festName(), prio = {};
  try {
    await runInParallel(todo, async (f) => {
      fest.synced.add(f.key);
      const m = myMovie(f.tmdb);
      if (m) {
        if (!(m.tags || []).includes(label)) await updateDoc(myMovieRef(f.tmdb), { tags: [...(m.tags || []), label] });
        if (prioOf(f) === undefined && m.myInterest != null) prio[f.key] = m.myInterest;
        return;
      }
      const d = await tmdb(`/movie/${f.tmdb}`);
      await setDoc(myMovieRef(f.tmdb), {
        tmdbId: f.tmdb, title: d.title || f.t, originalTitle: d.original_title && d.original_title !== d.title ? d.original_title : null,
        poster: d.poster_path || null, backdrop: d.backdrop_path || null, overview: d.overview || "",
        year: (d.release_date || "").slice(0, 4) || f.y, releaseDate: d.release_date || null, runtime: d.runtime || f.len || null,
        rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, voteCount: d.vote_count ?? null,
        lang: CONFIG.language, dataV: 0, fetchedAt: 0, status: "want", addedAt: Date.now(), tags: [label],
      });
    }, 3);
    const patch = { wl: [...new Set([...done, ...todo.map((f) => f.key)])] };
    if (Object.keys(prio).length) patch.p = prio;
    await festSave(patch);
  } catch (err) { console.warn("Festival watchlist", err); }
  festSyncing = false;
}
async function festSetPrio(f, v) {
  const cur = prioOf(f), next = cur === v ? null : v;
  const p = { [f.key]: next === null ? deleteField() : next };
  const out = {}, auto = {};
  if (next === 0) for (const s of f.s) if (!isOut(s)) { out[s.id] = true; auto[s.id] = true; }
  if (cur === 0 && next !== 0) for (const s of f.s) if (fest.plan?.auto?.[s.id]) { out[s.id] = deleteField(); auto[s.id] = deleteField(); }
  await festClaim();
  await festSave({ p, ...(Object.keys(out).length ? { out, auto } : {}) });
  const m = f.tmdb && myMovie(f.tmdb);
  if (m && next !== null && m.myInterest !== THUMB_OF[next]) save("movie", "mine", f.tmdb, { myInterest: THUMB_OF[next] });
}

// ---------- The schedule ----------
const DAY_START = 9 * 60, DAY_END = 25 * 60 + 30;
// Places your films: pinned ones first, then priority 3, 2, 1, each in the first screening you have not
// ruled out that does not clash with what is already placed (travel included). An online film can be
// watched at home any time within 24 hours of its release, so it is placed where there is room.
function festPlan(days) {
  const plan = fest.plan || {}, pins = plan.pin || {}, own = plan.own || [];
  const placed = [], unplaced = [];
  const blocks = (di) => [...placed.filter((x) => x.di === di), ...own.filter((o) => days.indexOf(o.day) === di).map((o) => ({ s: o.s, e: o.e, v: o.v || null }))];
  const fits = (di, s, e, v) => di >= 0 && !blocks(di).some((b) => s < b.e + (b.v ? fTravel(b.v, v) : 0) && e + (b.v ? fTravel(v, b.v) : 0) > b.s);
  const lenOf = (f, sc) => (sc.end ? ((fMin(sc.end) - fMin(sc.time) + 1440) % 1440) || f.len : f.len) || 90;
  const put = (f, sc, di, s, pinned) => placed.push({ key: f.key, sid: sc.id, di, s, e: s + lenOf(f, sc), t: f.t, v: isOnlineScr(sc) ? "Home" : sc.v, p: prioOf(f), on: isOnlineScr(sc), from: isOnlineScr(sc) ? sc : null, pinned });
  // An online screening: the first time it fits within 24 hours (not at night)
  const onlineSlot = (f, sc) => {
    const d0 = days.indexOf(sc.day), len = lenOf(f, sc), start = fMin(sc.time);
    if (d0 < 0) return null;
    for (let t = start; t + len <= start + 1440; t += 15) {
      // A day column runs from 06:00 to 06:00, so 01:00 belongs to the day before
      const off = t >= 1440 + 6 * 60 ? 1 : 0, tt = t - off * 1440, di = d0 + off;
      if (tt < DAY_START || tt + len > DAY_END || di >= days.length) continue;
      if (fits(di, tt, tt + len, "Home")) return [di, tt];
    }
    return null;
  };
  const rated = festFilms().filter((f) => prioOf(f) >= 1);
  const options = (f) => f.s.filter((s) => scrLive(s) && !isOut(s) && days.includes(s.day));
  const order = [...rated].sort((a, b) => (pins[b.key] ? 1 : 0) - (pins[a.key] ? 1 : 0) || prioOf(b) - prioOf(a) || options(a).length - options(b).length);
  for (const f of order) {
    const pin = pins[f.key], pinned = pin && f.s.find((s) => s.id === pin.id && scrLive(s));
    if (pinned) {
      if (isOnlineScr(pinned) && pin.day) { put(f, pinned, days.indexOf(pin.day), pin.s, true); continue; }
      put(f, pinned, days.indexOf(pinned.day), fMin(pinned.time), true); continue;
    }
    let done = false;
    for (const sc of options(f)) {
      if (isOnlineScr(sc)) { const slot = onlineSlot(f, sc); if (slot) { put(f, sc, slot[0], slot[1]); done = true; break; } continue; }
      const di = days.indexOf(sc.day), s = fMin(sc.time);
      if (fits(di, s, s + lenOf(f, sc), sc.v)) { put(f, sc, di, s); done = true; break; }
    }
    if (!done) unplaced.push(f);
  }
  // What an unplaced film could replace (⇄), or where it simply fits (dashed)
  const swaps = [], ghosts = [];
  for (const f of unplaced) for (const sc of options(f)) {
    if (isOnlineScr(sc)) continue;
    const di = days.indexOf(sc.day), s = fMin(sc.time), e = s + lenOf(f, sc);
    if (blocks(di).some((b) => !b.key && s < b.e + (b.v ? fTravel(b.v, sc.v) : 0) && e + (b.v ? fTravel(sc.v, b.v) : 0) > b.s)) continue;
    const hit = placed.filter((b) => b.di === di && s < b.e + fTravel(b.v, sc.v) && e + fTravel(sc.v, b.v) > b.s);
    if (!hit.length) ghosts.push({ key: f.key, sid: sc.id, di, s, e, t: f.t, v: sc.v, p: prioOf(f) });
    else if (hit.length === 1 && !hit[0].on) swaps.push({ key: f.key, sid: sc.id, di, s, e, t: f.t, v: sc.v, p: prioOf(f), with: hit[0].key });
  }
  return { placed, unplaced, swaps, ghosts, own };
}

// The days drawn as columns, with travel between places (every day starts and ends at home)
function festColumns(days, placed, own) {
  return days.map((d, di) => {
    const b = [...placed.filter((x) => x.di === di).map((x) => ({ ...x, k: "f" })),
      ...own.map((o, oi) => ({ ...o, oi, k: "c" })).filter((o) => o.day === d)];
    const stops = b.filter((x) => x.k === "f" || x.v).sort((a, c) => a.s - c.s);
    const trav = [];
    if (stops.length) {
      const seq = [{ v: "Home", e: null }, ...stops, { v: "Home", s: null }];
      for (let i = 1; i < seq.length; i++) {
        const a = seq[i - 1], c = seq[i], m = fTravel(a.v, c.v);
        if (!m) continue;
        const s = c.s != null ? c.s - m - 5 : a.e + 5;
        trav.push({ k: "t", s, e: s + m, t: `${a.v} → ${c.v} ${m} min` });
      }
    }
    return { d, b: [...b, ...trav] };
  });
}

// ---------- Drawing ----------
const festTabs = () => (isOwnerOf() ? [["films", "Films"], ["schedule", "Schedule"]] : [["schedule", "Schedule"]]);
function festNavHtml() {
  if (!fest.list.length) return "";
  return `<div class="grp">${icon("ticket", 14)}GFF</div>
    ${[...fest.list].reverse().map((f) => `<button class="nav ${state.view === "fest" && fest.year === f.year ? "on" : ""}" data-fa="nav" data-y="${f.year}">${icon("film")}<span>${f.year}</span></button>`).join("")}`;
}
const festTabNow = () => (festTabs().some(([t]) => t === fest.tab) ? fest.tab : "schedule");

function renderFest() {
  const main = $("#main");
  main.dataset.view = "fest";
  if (!fest.year) { main.innerHTML = `<p class="empty">No festival yet.</p>`; return; }
  if (!fest.prog || fest.plan === null || fest.shared === null) {
    main.innerHTML = fest.progErr ? `<p class="empty">${esc(fest.progErr)}</p>` : `<div class="splash"><div class="spinner"></div></div>`;
    return;
  }
  festSync();
  const tab = festTabNow();
  const head = `${pageH1(festName())}${festTabs().length > 1 ? `<div class="modes ftabs">${festTabs().map(([t, l]) => `<button class="${t === tab ? "on" : ""}" data-fa="nav" data-t="${t}">${l}</button>`).join("")}</div>` : ""}`;
  if (tab === "films") return renderFestFilms(main, head);
  return renderFestSchedule(main, head);
}

function festNewsHtml() {
  const n = festNews();
  if (!n || !isOwnerOf()) return "";
  const parts = [];
  if (n.newFilms.length) parts.push(`${n.newFilms.length} new ${n.newFilms.length === 1 ? "film" : "films"}`);
  if (n.changed.length) parts.push(`${n.changed.length} changed ${n.changed.length === 1 ? "screening" : "screenings"}`);
  const since = new Date(n.since);
  return `<div class="fnews"><div><b>${parts.join(" and ")}</b> since ${since.getDate()} ${FMON[since.getMonth()].toLowerCase()} ${fClock(since.getHours() * 60 + since.getMinutes())}
    ${n.changed.length ? `<ul>${n.changed.map(({ f, s }) => `<li>${esc(f.t)}: ${s.gone ? `<s>${fDate(s.day)} ${s.time} · ${esc(s.v)}</s> cancelled` : `<s>${fShort(s.was.day)} ${s.was.time}${s.was.v !== s.v ? ` · ${esc(s.was.v)}` : ""}</s> → ${fShort(s.day)} ${s.time} · ${esc(s.v)}`}</li>`).join("")}</ul>` : ""}</div>
    <div class="fnews-b">${n.newFilms.length ? `<button class="chip ${fest.filter === "new" ? "on" : ""}" data-fa="filter" data-v="${fest.filter === "new" ? "all" : "new"}">Show new</button>` : ""}<button class="chip" data-fa="ack">Got it</button></div></div>`;
}

// ---------- Tips: Watch, Maybe or Skip ----------
// Claude's tips come from gff/<year>-tips.json (written by Claude from your ratings and comments).
// Films without one get a tip worked out here, from the films you have rated that are most like it.
const TIP = { yes: "Watch", may: "Maybe", no: "Skip" };
let tipCache = { key: "", map: new Map() };
const tipRated = () => list("movie", "mine").filter((m) => m.status === "seen" && m.myRating);
function tipFeatures(f) {
  const m = f.tmdb ? myMovie(f.tmdb) : null;
  return { id: f.tmdb, dir: new Set([...fList(f.d), ...(m?.directors || [])]), gen: new Set(m?.genres || []), kw: new Set(m?.keywords || []), co: m?.country || null, la: m?.originalLanguage || null };
}
function tipScore(a, m) {
  if (String(m.tmdbId) === String(a.id)) return 0;
  let s = 0;
  if ((m.directors || []).some((d) => a.dir.has(d))) s += 6;
  s += Math.min(4.5, (m.genres || []).filter((g) => a.gen.has(g)).length * 1.5);
  s += Math.min(6, (m.keywords || []).filter((k) => a.kw.has(k)).length);
  if (a.co && m.country === a.co) s += 1;
  if (a.la && a.la !== "en" && m.originalLanguage === a.la) s += 1;
  return s;
}
const tipQuote = (m) => {
  const t = (m.review || "").replace(/^\s*GFF\s?\d{4}\s?#\s?\d+\s*/i, "").trim();
  if (!t) return null;
  const first = t.split(/(?<=[.!?])\s+/)[0];
  return first.length > 160 ? first.slice(0, 157).trimEnd() + " …" : first;
};
function autoTip(f) {
  const a = tipFeatures(f);
  if (!a.gen.size && !a.kw.size && !a.dir.size) return null;
  const rated = tipRated();
  const gff = rated.filter((m) => (m.tags || []).some((t) => /^GFF /.test(t)));
  const base = (gff.length ? gff : rated).reduce((t, m) => t + m.myRating, 0) / Math.max(1, (gff.length ? gff : rated).length);
  const near = rated.map((m) => ({ m, s: tipScore(a, m) })).filter((x) => x.s >= 3).sort((x, y) => y.s - x.s).slice(0, 8);
  const w = near.reduce((t, x) => t + x.s, 0);
  if (w < 9) return null;
  const pred = near.reduce((t, x) => t + x.s * x.m.myRating, 0) / w;
  const v = pred - base >= 0.35 ? "yes" : pred - base <= -0.35 ? "no" : "may";
  const hi = near.filter((x) => x.m.myRating >= base).slice(0, 3), lo = near.filter((x) => x.m.myRating < base).slice(0, 3);
  const sameDir = near.find((x) => (x.m.directors || []).some((d) => a.dir.has(d)));
  const lead = v === "yes" ? hi[0] : v === "no" ? lo[0] : near[0];
  const q = near.find((x) => x === lead && tipQuote(x.m)) || near.find((x) => tipQuote(x.m));
  return {
    v, auto: true,
    text: `${sameDir ? `Same director as ${titleOf(sameDir.m)}. ` : ""}${v === "yes" ? "Like films you rated high:" : v === "no" ? "Like films you rated low:" : "Like films you rated both high and low:"}`,
    refs: hi.map((x) => [titleOf(x.m), x.m.myRating]), lo: lo.map((x) => [titleOf(x.m), x.m.myRating]),
    q: q ? [tipQuote(q.m), titleOf(q.m)] : null,
  };
}
function tipOf(f) {
  const own = fest.tips?.tips?.[f.key];
  if (own) return own;
  const key = `${fest.year}:${state.data.movie.mine.length}:${fest.prog?.updated}`;
  if (tipCache.key !== key) tipCache = { key, map: new Map() };
  if (!tipCache.map.has(f.key)) tipCache.map.set(f.key, autoTip(f));
  return tipCache.map.get(f.key);
}
const tipRef = ([t, r], lo) => `<span class="ref ${lo ? "lo" : ""}">${esc(t)}<b>${String(r)}</b></span>`;
function tipBoxHtml(t) {
  return `<div class="ftipbox"><p>${esc(t.text)}</p>
    ${(t.refs || []).length || (t.lo || []).length ? `<div class="refs">${(t.refs || []).map((x) => tipRef(x)).join("")}${(t.lo || []).map((x) => tipRef(x, 1)).join("")}</div>` : ""}
    ${t.q ? `<q>${esc(t.q[0])}</q><div class="src">You on ${esc(t.q[1])}</div>` : ""}
    ${t.auto ? "" : `<div class="src">Claude</div>`}</div>`;
}

// Films: the program with your priorities
const FFAC = { day: "Date", venue: "Cinema", sec: "Section", country: "Country", kind: "Type", genre: "Genre", prem: "Premiere", lang: "Language", strand: "Strand", theme: "Theme", dir: "Director", subs: "Subtitles", tip: "Tip" };
const fList = (s) => (s || "").split(", ").filter(Boolean);
const fHas = (f, [k, v]) => k === "day" ? f.s.some((s) => s.day === v && scrLive(s)) : k === "venue" ? f.s.some((s) => s.v === v && scrLive(s))
  : k === "sec" ? f.sec.includes(v) : k === "country" ? fList(f.c).includes(v) : k === "kind" ? f.kind === v : k === "genre" ? (f.genres || []).includes(v)
  : k === "prem" ? f.prem === v : k === "lang" ? fList(f.lang).includes(v) : k === "strand" ? f.strand === v : k === "theme" ? (f.themes || []).includes(v)
  : k === "dir" ? fList(f.d).includes(v) : k === "subs" ? f.subs === v : k === "tip" ? TIP[tipOf(f)?.v] === v : true;
const fNorm = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const fMatchQ = (f) => !fest.q || fNorm([f.t, f.sv, f.orig, f.d, f.cast, f.writer, f.c, f.tag, f.syn].join(" ")).includes(fNorm(fest.q));
function festShown() {
  const groups = [...new Set(fest.facets.map((x) => x[0]))];
  return festFilms().filter((f) => {
    const p = prioOf(f);
    if (fest.filter === "new" && !isNewFilm(f)) return false;
    if (fest.filter === "un" && p !== undefined) return false;
    if (/^\d$/.test(fest.filter) && p !== +fest.filter) return false;
    return groups.every((k) => fest.facets.some((x) => x[0] === k && fHas(f, x))) && fMatchQ(f);
  });
}
const fLink = (k, v, cls = "flk", label = v) => `<button class="${cls}" data-fa="facet" data-k="${k}" data-v="${esc(v)}">${esc(label)}</button>`;
function festScrHtml(f) {
  if (!f.s.length) return `<span class="muted small">No screenings yet</span>`;
  return f.s.map((s) => {
    const label = isOnlineScr(s) ? `Online · ${fShort(s.day)} ${s.time} – ${fShort(fAddDay(s.day, 1))} ${s.time}` : `${fShort(s.day)} ${s.time} · ${s.v}`;
    const extra = [s.note, ...(s.with || []).map((w) => `with ${w}`)].filter(Boolean).join(" · ");
    return `<button class="fscr ${s.gone ? "gone" : isOut(s) ? "out" : ""} ${s.changed && s.changed > (fest.plan?.ack || "") ? "moved" : ""}" ${s.gone ? "disabled" : `data-fa="out" data-id="${s.id}"`}>${esc(label)}${extra ? ` · ${esc(extra)}` : ""}</button>`;
  }).join("");
}
// GFF text: paragraphs, "#### Heading" lines and the "- Name" signature
const fSynP = (x) => `<p${/^- /.test(x) ? ` class="muted"` : ""}>${x.split("\n").map((l) => /^#+ /.test(l) ? `<b>${esc(l.replace(/^#+ /, ""))}</b>` : esc(l)).join("<br>")}</p>`;
function festCard(f) {
  const p = prioOf(f), open = fest.open.has(f.key), tip = isOwnerOf() ? tipOf(f) : null;
  return `<article class="ffilm">
    <div class="fprio" role="group" aria-label="Priority">${[0, 1, 2, 3].map((v) => `<button class="${p === v ? `on p${v}` : ""}" data-fa="prio" data-k="${esc(f.key)}" data-v="${v}" aria-pressed="${p === v}">${v}</button>`).join("")}</div>
    ${f.img ? `<img class="fposter" src="${esc(f.img)}" alt="" loading="lazy">` : `<div class="fposter"></div>`}
    <div class="fbody">
      <button class="fttl" data-fa="open" data-k="${esc(f.key)}" aria-expanded="${open}">${esc(f.t)} <small>${esc(f.y)}</small>${isNewFilm(f) ? `<span class="fnew">New</span>` : ""}</button>${tip ? `<button class="ftip ${tip.v}" data-fa="tip" data-k="${esc(f.key)}" aria-expanded="${fest.tipOpen.has(f.key)}">${TIP[tip.v]}</button>` : ""}
      ${tip && fest.tipOpen.has(f.key) ? tipBoxHtml(tip) : ""}
      ${f.orig || (f.sv && f.sv !== f.t) ? `<div class="muted small">${esc([f.sv !== f.t ? f.sv : "", f.orig].filter(Boolean).join(" · "))}</div>` : ""}
      <div class="fmeta">${fList(f.d).map((d) => fLink("dir", d)).join(", ")}<span>·</span>${fList(f.c).map((c) => fLink("country", c)).join(", ")}${f.len ? `<span>·</span>${fmtDuration(f.len)}` : ""}${f.kind ? `<span>·</span>${fLink("kind", f.kind)}` : ""}${f.lang ? `<span>·</span>${fList(f.lang).map((l) => fLink("lang", l)).join(", ")}` : ""}</div>
      <div class="ftags">${f.prem ? `<span class="ftag">${esc(f.prem)}</span>` : ""}${f.sec.map((s) => fLink("sec", s, "ftag sec")).join("")}${f.strand ? fLink("strand", f.strand, "ftag", `Strand: ${f.strand}`) : ""}${(f.genres || []).map((g) => fLink("genre", g, "ftag")).join("")}${f.subs ? fLink("subs", f.subs, "ftag", `Subtitles: ${f.subs}`) : ""}${(f.themes || []).map((t) => fLink("theme", t, "ftag")).join("")}</div>
      <div class="fscrs">${festScrHtml(f)}</div>
      ${open ? `<div class="fmore">${f.tag ? `<p class="ftl">${esc(f.tag)}</p>` : ""}${f.syn ? f.syn.split(/\n\n/).map(fSynP).join("") : ""}
        ${f.writer ? `<p class="small"><span class="muted">Screenplay</span> ${esc(f.writer)}</p>` : ""}${f.cast ? `<p class="small"><span class="muted">Cast</span> ${esc(f.cast)}</p>` : ""}
        <a href="${esc(f.url)}" target="_blank" rel="noopener">Open on goteborgfilmfestival.se ↗</a></div>` : ""}
    </div></article>`;
}
function festListHtml() {
  const show = festShown();
  const key = (f) => fest.group === "sec" ? f.sec[0] || "Other" : fest.group === "strand" ? f.strand || "No strand" : fest.group === "kind" ? f.kind || "Other" : fest.group === "tip" ? TIP[tipOf(f)?.v] || "No tip"
    : fest.group === "p" ? (prioOf(f) === undefined ? "Not rated" : `Priority ${prioOf(f)}`) : fest.group === "day" ? ((f.s.find((s) => scrLive(s) && !isOut(s)) || f.s[0])?.day || "No screenings") : "";
  if (!show.length) return `<p class="empty">No films match.</p>`;
  if (fest.group === "none") return show.map(festCard).join("");
  const order = fest.group === "p" ? ["Priority 3", "Priority 2", "Priority 1", "Priority 0", "Not rated"] : fest.group === "tip" ? ["Watch", "Maybe", "Skip", "No tip"] : null;
  const groups = [...new Set(show.map(key))].sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : String(a).localeCompare(String(b))));
  return groups.map((g) => {
    const fs = show.filter((f) => key(f) === g), c = fest.closed.has(g);
    return `<button class="fghead" data-fa="group" data-g="${esc(g)}" aria-expanded="${!c}">${esc(fest.group === "day" && /^\d{4}/.test(g) ? fDate(g) : g)}<span>${fs.length} ${fs.length === 1 ? "film" : "films"}</span></button>${c ? "" : fs.map(festCard).join("")}`;
  }).join("");
}
function renderFestFilms(main, head) {
  const films = festFilms(), n = (v) => films.filter((f) => prioOf(f) === v).length, un = films.filter((f) => prioOf(f) === undefined).length;
  const uniq = (a) => [...new Set(a.filter(Boolean))].sort((x, y) => String(x).localeCompare(String(y)));
  const opts = {
    day: festDays().filter((d) => films.some((f) => f.s.some((s) => s.day === d))), venue: uniq(films.flatMap((f) => f.s.map((s) => s.v))),
    sec: uniq(films.flatMap((f) => f.sec)), country: uniq(films.flatMap((f) => fList(f.c))), kind: uniq(films.map((f) => f.kind)),
    genre: uniq(films.flatMap((f) => f.genres || [])), prem: uniq(films.map((f) => f.prem)), lang: uniq(films.flatMap((f) => fList(f.lang))),
    strand: uniq(films.map((f) => f.strand)), theme: uniq(films.flatMap((f) => f.themes || [])),
    tip: isOwnerOf() ? ["yes", "may", "no"].map((v) => TIP[v]).filter((l) => films.some((f) => TIP[tipOf(f)?.v] === l)) : [],
  };
  const tile = (f, v, l) => `<button class="tile ftile ${fest.filter === f ? "on" : ""}" data-fa="filter" data-v="${fest.filter === f ? "all" : f}"><div class="v">${v}</div><div class="l">${l}</div></button>`;
  const upd = !!fest.prog.updated;
  main.innerHTML = `${head}
    ${festNewsHtml()}
    <div class="tiles ftiles">
      ${tile("un", `${films.length - un} of ${films.length}`, "rated")}
      ${[3, 2, 1, 0].map((v) => tile(String(v), `<span class="fdot" style="background:${PRIO_COL[v]}"></span>${n(v)}`, `priority ${v}`)).join("")}
    </div>
    <input id="fq" class="fsearch" type="search" placeholder="Search title, director, cast, text…" value="${esc(fest.q)}" autocomplete="off">
    <div class="fsels">${Object.entries(opts).filter(([, vs]) => vs.length).map(([k, vs]) => `<select data-fa="addf" data-k="${k}" aria-label="${FFAC[k]}"><option value="">${FFAC[k]}</option>${vs.map((v) => `<option value="${esc(v)}" ${fest.facets.some((x) => x[0] === k && x[1] === v) ? "disabled" : ""}>${esc(k === "day" ? fDate(v) : v)}</option>`).join("")}</select>`).join("")}
      <select data-fa="groupby" aria-label="Group by">${[["none", "Group by"], ["sec", "Section"], ["strand", "Strand"], ["day", "Day"], ["p", "Priority"], ["kind", "Type"], ...(isOwnerOf() ? [["tip", "Tip"]] : [])].map(([k, l]) => `<option value="${k}" ${fest.group === k ? "selected" : ""}>${k === "none" && fest.group !== "none" ? "No grouping" : l}</option>`).join("")}</select></div>
    ${fest.facets.length || fest.filter !== "all" ? `<div class="chips">${fest.filter !== "all" ? `<button class="chip on" data-fa="filter" data-v="all">${fest.filter === "un" ? "Not rated" : fest.filter === "new" ? "New" : `Priority ${fest.filter}`} ✕</button>` : ""}${fest.facets.map(([k, v], i) => `<button class="chip on" data-fa="rmf" data-i="${i}">${FFAC[k]}: ${esc(k === "day" ? fDate(v) : v)} ✕</button>`).join("")}${fest.facets.length > 1 ? `<button class="chip" data-fa="rmf" data-i="all">Clear all</button>` : ""}</div>` : ""}
    <div id="flist">${festListHtml()}</div>
    ${upd || fest.run ? `<p class="muted small fupd">${fest.run ? `${fest.run.ok ? "Checked" : `<span class="fbad">Check failed</span>`} ${fStamp(fest.run.at)}` : ""}${upd && fest.run ? " · " : ""}${upd ? `Program updated ${fStamp(fest.prog.updated)}` : ""}</p>` : ""}`;
}

// Schedule: your plan, or the locked copy
function renderFestSchedule(main, head) {
  const owner = isOwnerOf(), sh = fest.shared || {}, days = festDays();
  const view = !owner || sh.locked ? sh.snap : null;
  if (!owner && !sh.snap) { main.innerHTML = `${head}<p class="empty">Not ready yet</p>`; return; }
  let placed, own, swaps = [], ghosts = [], unplaced = [];
  if (view) { placed = view.placed.map((x) => ({ ...x, di: days.indexOf(x.day) })).filter((x) => x.di >= 0); own = view.own || []; }
  else ({ placed, own, swaps, ghosts, unplaced } = festPlan(days));
  const cols = festColumns(days, placed, own);
  if (!view) cols.forEach((c, di) => ghosts.filter((g) => g.di === di).forEach((g) => c.b.push({ ...g, k: "g" })));
  // A locked screening that GFF has moved or cancelled
  const moved = (x) => { const f = filmByKey(x.key), s = f?.s.find((y) => y.id === x.sid); return !s || s.gone || f.gone || (!x.on && (s.day !== days[x.di] || fMin(s.time) !== x.s || s.v !== x.v)) ? s || { gone: true } : null; };
  const H = (DAY_END - DAY_START);
  const sel = fest.sel;
  const blk = (x, di, bi) => {
    const top = x.s - DAY_START, h = Math.max(16, x.e - x.s - 2), id = `${di}-${bi}`;
    if (x.k === "t") return `<div class="fblk t" style="top:${top}px;height:${h}px">${esc(x.t)}</div>`;
    if (x.k === "c") return `<button class="fblk c ${sel === id ? "sel" : ""}" data-fa="sel" data-s="${id}" style="top:${top}px;height:${h}px"><b>${esc(x.t)}</b><span>${fClock(x.s)}–${fClock(x.e)}</span>${x.v ? `<span>${esc(x.v)}</span>` : ""}</button>`;
    const sw = view ? 0 : swaps.filter((w) => w.with === x.key).length, mv = view && moved(x);
    return `<button class="fblk ${x.k === "g" ? "g" : "f"} ${x.on ? "on" : ""} ${mv ? "moved" : ""} ${sel === id ? "sel" : ""}" data-fa="sel" data-s="${id}" style="top:${top}px;height:${h}px;--c:${venueCol(x.v)}">${view || x.p == null ? "" : `<span class="pr">${x.p}</span>`}<b>${esc(x.t)}</b><span>${fClock(x.s)}–${fClock(x.e)} · ${fDur(x.e - x.s)}</span><span>${esc(x.v)}</span>${sw ? `<span class="sw">⇄ ${sw}</span>` : ""}</button>`;
  };
  const hours = Array.from({ length: 16 }, (_, i) => 10 + i).map((h) => `<div style="top:${h * 60 - DAY_START}px">${String(h % 24).padStart(2, "0")}:00</div>`).join("");
  const lines = Array.from({ length: 16 }, (_, i) => 10 + i).map((h) => `<span class="hl" style="top:${h * 60 - DAY_START}px"></span>`).join("");
  const nF = placed.length, cin = placed.filter((x) => !x.on).length;
  const movedList = view ? placed.filter(moved) : [];
  main.innerHTML = `${head}
    ${owner ? `<div class="fbar"><button class="chip ${sh.locked ? "on" : ""}" data-fa="lock">${icon("lock", 14)} ${sh.locked ? "Locked · unlock to change" : "Lock schedule"}</button>${!sh.locked ? `<button class="chip" data-fa="ownform">+ Own block</button>` : ""}</div>` : ""}
    ${owner && !sh.locked && fest.ownForm ? festOwnFormHtml(days) : ""}
    ${movedList.length ? `<div class="fnews warn">${movedList.map((x) => { const s = moved(x); return `<div><b>${esc(x.t)}</b>: ${s.gone ? "cancelled" : `now ${fDate(s.day)} ${s.time} · ${esc(s.v)}`}</div>`; }).join("")}</div>` : ""}
    ${owner && !sh.locked ? `<div class="tiles ftiles"><div class="tile"><div class="v">${nF}</div><div class="l">films · ${cin} cinema, ${nF - cin} at home</div></div><div class="tile"><div class="v">${[3, 2, 1].map((v) => placed.filter((x) => x.p === v).length).join(" · ")}</div><div class="l">priority 3 · 2 · 1</div></div><div class="tile"><div class="v">⇄ ${swaps.length}</div><div class="l">possible swaps</div></div><div class="tile"><div class="v">${unplaced.length}</div><div class="l">rated, not in the schedule</div></div></div>` : ""}
    <div class="fdaychips">${days.map((d, i) => `<button class="chip" data-fa="day" data-i="${i}">${fShort(d)}</button>`).join("")}</div>
    <div class="fdays" id="fdays"><div class="fgrid" style="--n:${days.length};--h:${H}">
      <div class="fdh"></div>${cols.map((c, i) => `<div class="fdh" id="fday${i}">${fDate(c.d)}</div>`).join("")}
      <div class="fhours">${hours}</div>${cols.map((c, di) => `<div class="fcol">${lines}${c.b.map((x, bi) => blk(x, di, bi)).join("")}</div>`).join("")}
    </div></div>
    ${owner && !sh.locked ? `<div class="fside">${festDetailHtml(cols, swaps, days)}${unplaced.length ? `<div class="card fcard"><h3>Rated, not in the schedule</h3><ul>${unplaced.map((f) => `<li><span class="fdot" style="background:${PRIO_COL[prioOf(f)]}"></span>${esc(f.t)} <span class="muted small">${f.s.filter((s) => scrLive(s) && !isOut(s)).length ? "" : "· no screenings left"}</span></li>`).join("")}</ul></div>` : ""}</div>` : ""}`;
  festFitColumns();
}
// Whole days only: the column width makes a whole number of days fit, so a day is never half hidden
function festFitColumns() {
  const box = $("#fdays"), g = box?.querySelector(".fgrid");
  if (!box || !g) return;
  const n = Number(getComputedStyle(g).getPropertyValue("--n")) || 1;
  const w = box.clientWidth - 50, k = Math.max(1, Math.min(n, Math.floor(w / 150)));
  g.style.gridTemplateColumns = `48px repeat(${n}, ${Math.floor(w / k)}px)`;
}
addEventListener("resize", () => { if (state.view === "fest") festFitColumns(); });

function festOwnFormHtml(days) {
  const places = [...new Set(["Home", ...Object.keys(VENUE_COL).filter((v) => v !== "Home"), ...festFilms().flatMap((f) => f.s.map((s) => s.v)).filter((v) => v !== "Online")])];
  return `<form class="fown" id="fown">
    <label>What<input name="t" required placeholder="Dinner, gig …"></label>
    <label>Day<select name="d">${days.map((d) => `<option value="${d}">${fDate(d)}</option>`).join("")}</select></label>
    <label>From<input name="s" inputmode="numeric" autocomplete="off" placeholder="18:00" required></label>
    <label>To<input name="e" inputmode="numeric" autocomplete="off" placeholder="20:00" required></label>
    <label>Where<select name="v"><option value="">No travel</option>${places.map((v) => `<option>${esc(v)}</option>`).join("")}</select></label>
    <button class="btn primary" type="submit">Add</button></form>`;
}
const fParseTime = (el) => {
  const m = el.value.trim().match(/^(\d{1,2})(?:[:.]?(\d{2}))?$/);
  const ok = m && +m[1] < 24 && (!m[2] || +m[2] < 60);
  el.setCustomValidity(ok ? "" : "Write a time like 18 or 18:30");
  if (!ok) { el.reportValidity(); return null; }
  el.value = `${m[1].padStart(2, "0")}:${m[2] || "00"}`;
  return fMin(el.value);
};

function festDetailHtml(cols, swaps, days) {
  const [di, bi] = fest.sel.split("-").map(Number), x = fest.sel ? cols[di]?.b[bi] : null;
  if (!x || x.k === "t") return "";
  if (x.k === "c") return `<div class="card fcard"><h3>${esc(x.t)}</h3><p class="muted small">${fDate(x.day)} ${fClock(x.s)}–${fClock(x.e)}${x.v ? ` · ${esc(x.v)}` : ""}</p><div class="fbtns"><button class="btn" data-fa="ownrm" data-i="${x.oi}">Remove</button></div></div>`;
  const f = filmByKey(x.key);
  if (!f) return "";
  const dot = `<span class="fdot" style="background:${venueCol(x.v)}"></span>`;
  if (x.k === "g") return `<div class="card fcard"><h3>${dot}${esc(x.t)} <span class="muted small">priority ${x.p}</span></h3><p class="muted small">${fDate(days[x.di])} ${fClock(x.s)}–${fClock(x.e)} · ${esc(x.v)}</p>
    <div class="fbtns"><button class="btn primary" data-fa="pin" data-k="${esc(x.key)}" data-id="${x.sid}">Add</button><button class="btn" data-fa="out" data-id="${x.sid}">Not this one</button></div></div>`;
  const others = f.s.filter((s) => scrLive(s) && s.id !== x.sid && !isOnlineScr(s));
  const alts = swaps.filter((w) => w.with === x.key);
  const pinned = !!fest.plan?.pin?.[x.key];
  return `<div class="card fcard"><h3>${dot}${esc(x.t)} <span class="muted small">priority ${x.p}</span></h3>
    <p class="muted small">${fDate(days[x.di])} ${fClock(x.s)}–${fClock(x.e)} · ${esc(x.v)} · ${fmtDuration(x.e - x.s)}</p>
    ${x.on && x.from ? `<p class="small">Online ${fShort(x.from.day)} ${x.from.time} – ${fShort(fAddDay(x.from.day, 1))} ${x.from.time}</p>
      <form class="fmove" data-k="${esc(x.key)}" data-id="${x.sid}"><label>Watch at<select name="d">${days.filter((d) => d === x.from.day || d === fAddDay(x.from.day, 1)).map((d) => `<option value="${d}" ${d === days[x.di] ? "selected" : ""}>${fShort(d)}</option>`).join("")}</select></label><input name="t" inputmode="numeric" value="${fClock(x.s)}" aria-label="Time"><button class="btn" type="submit">Move</button></form>` : ""}
    ${others.length ? `<h4>Other screenings</h4><ul>${others.map((s) => `<li><span>${fShort(s.day)} ${s.time} · ${esc(s.v)}${isOut(s) ? ` <span class="muted small">· ruled out</span>` : ""}</span>${isOut(s) ? "" : `<button class="btn small" data-fa="pin" data-k="${esc(x.key)}" data-id="${s.id}">Use</button>`}</li>`).join("")}</ul>` : ""}
    ${alts.length ? `<h4>⇄</h4><ul>${alts.map((w) => `<li><span><span class="fdot" style="background:${venueCol(w.v)}"></span><b>${esc(w.t)}</b> <span class="muted small">priority ${w.p} · ${fShort(days[w.di])} ${fClock(w.s)} · ${esc(w.v)}</span></span><button class="btn small" data-fa="pin" data-k="${esc(w.key)}" data-id="${w.sid}">Use</button></li>`).join("")}</ul>` : ""}
    <div class="fbtns">${pinned ? `<button class="btn" data-fa="unpin" data-k="${esc(x.key)}">Unpin</button>` : ""}<button class="btn" data-fa="drop" data-k="${esc(x.key)}" data-id="${x.sid}">Drop</button></div></div>`;
}

// ---------- Actions ----------
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-fa]");
  if (!t || t.tagName === "SELECT" || t.tagName === "FORM") return;
  const a = t.dataset.fa, plan = fest.plan || {};
  switch (a) {
    case "nav":
      state.view = "fest"; state.moreOpen = false; clearSearch();
      if (t.dataset.t) { fest.tab = t.dataset.t; localStorage.setItem("fest-tab", fest.tab); }
      if (t.dataset.y && Number(t.dataset.y) !== fest.year) festOpenYear(Number(t.dataset.y));
      $("#main").innerHTML = ""; window.scrollTo(0, 0);
      return render();
    case "filter": fest.filter = t.dataset.v; return render();
    case "facet": { const x = [t.dataset.k, t.dataset.v]; if (!fest.facets.some((y) => y[0] === x[0] && y[1] === x[1])) fest.facets.push(x); render(); return window.scrollTo(0, 0); }
    case "rmf": fest.facets = t.dataset.i === "all" ? [] : fest.facets.filter((_, i) => i !== +t.dataset.i); return render();
    case "group": { const g = t.dataset.g; fest.closed.has(g) ? fest.closed.delete(g) : fest.closed.add(g); return render(); }
    case "open": { const k = t.dataset.k; fest.open.has(k) ? fest.open.delete(k) : fest.open.add(k); return render(); }
    case "tip": { const k = t.dataset.k; fest.tipOpen.has(k) ? fest.tipOpen.delete(k) : fest.tipOpen.add(k); return render(); }
    case "prio": { const f = filmByKey(t.dataset.k); if (f) await festSetPrio(f, +t.dataset.v); return; }
    case "out": {
      const id = t.dataset.id;
      fest.sel = "";
      await festClaim();
      return festSave(isOut({ id }) ? { out: { [id]: deleteField() }, auto: { [id]: deleteField() } } : { out: { [id]: true }, auto: { [id]: deleteField() } });
    }
    case "ack": fest.filter = fest.filter === "new" ? "all" : fest.filter; return festAck();
    case "sel": fest.sel = fest.sel === t.dataset.s ? "" : t.dataset.s; return render();
    case "day": { const el = $(`#fday${t.dataset.i}`), box = $("#fdays"); if (el && box) box.scrollTo({ left: el.offsetLeft - 48, behavior: "smooth" }); return; }
    case "pin": fest.sel = ""; return festSave({ pin: { [t.dataset.k]: { id: t.dataset.id } } });
    case "unpin": fest.sel = ""; return festSave({ pin: { [t.dataset.k]: deleteField() } });
    case "drop": fest.sel = ""; return festSave({ out: { [t.dataset.id]: true }, pin: { [t.dataset.k]: deleteField() } });
    case "ownform": fest.ownForm = !fest.ownForm; return render();
    case "ownrm": { const own = [...(plan.own || [])]; own.splice(+t.dataset.i, 1); fest.sel = ""; return festSave({ own }); }
    case "lock": {
      const sh = fest.shared || {};
      if (sh.locked) return setDoc(sharedRef(), { locked: false }, { merge: true }).catch((err) => toast("Could not save: " + err.message));
      const days = festDays(), { placed, own } = festPlan(days);
      const snap = { placed: placed.map(({ key, sid, di, s, e, t: title, v, on }) => ({ key, sid, day: days[di], s, e, t: title, v, on })), own };
      await setDoc(sharedRef(), { owner: sh.owner || state.user.uid, locked: true, lockedAt: new Date().toISOString(), snap }, { merge: true })
        .catch((err) => toast("Could not save: " + err.message));
      fest.sel = "";
      return;
    }
  }
});
document.addEventListener("change", (e) => {
  const t = e.target.closest("[data-fa]");
  if (!t) return;
  if (t.dataset.fa === "addf" && t.value) { fest.facets.push([t.dataset.k, t.value]); render(); }
  if (t.dataset.fa === "groupby") { fest.group = t.value; fest.closed.clear(); render(); }
  if (t.dataset.fa === "year") { festOpenYear(Number(t.value)); state.view = "fest"; }
});
document.addEventListener("input", (e) => {
  if (e.target.id !== "fq") return;
  fest.q = e.target.value.trim();
  const l = $("#flist"); if (l) l.innerHTML = festListHtml();
});
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.id === "fown") {
    e.preventDefault();
    const s = fParseTime(f.s), en = fParseTime(f.e);
    if (s == null || en == null) return;
    if (en <= s) { f.e.setCustomValidity("Ends before it starts"); f.e.reportValidity(); return; }
    fest.ownForm = false;
    festSave({ own: [...(fest.plan?.own || []), { day: f.d.value, s, e: en, t: f.t.value.trim(), v: f.v.value }] });
  }
  if (f.classList.contains("fmove")) {
    e.preventDefault();
    const tm = fParseTime(f.t);
    if (tm == null) return;
    fest.sel = "";
    festSave({ pin: { [f.dataset.k]: { id: f.dataset.id, day: f.d.value, s: tm } } });
  }
});
