// Language of the site: "zh" or "en"; the default is the first of `languages` in site.yaml.
//
// Interface text is written in place as pairs, `tr("中文", "English")`. Content fields are
// `{ zh, en }` and are read with `text(value)`, which falls back to zh when en is missing.
// The choice is kept in the browser ("site-lang"); `?lang=en|zh` (before the `#`) overrides it.
import { site } from "./site.js";

const KEY = "site-lang";
export const LANGS = ["zh", "en"];

function initialLang() {
  try {
    const query = new URLSearchParams(location.search).get("lang");
    if (LANGS.includes(query)) return query;
    const saved = localStorage.getItem(KEY);
    if (LANGS.includes(saved)) return saved;
  } catch {}
  return LANGS.includes(site.languages?.[0]) ? site.languages[0] : "zh";
}

/** The current language (a live binding). */
export let lang = initialLang();

/** The text of the current language: `tr("中文", "English")`. */
export function tr(zh, en) {
  return lang === "en" && en != null ? en : zh;
}

/** A content field `{ zh, en }` (or a plain string) in the current language. */
export function text(value) {
  if (value == null) return "";
  if (typeof value !== "object") return String(value);
  return lang === "en" && value.en != null && value.en !== "" ? value.en : value.zh ?? value.en ?? "";
}

export function applyLang() {
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
}

/** Switches the language, remembers it and tells the page ("site-lang-change"). */
export function setLang(next) {
  if (!LANGS.includes(next) || next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, next); } catch {}
  const url = new URL(location.href);
  if (url.searchParams.has("lang")) {
    url.searchParams.set("lang", next);
    history.replaceState(null, "", url);
  }
  applyLang();
  document.dispatchEvent(new Event("site-lang-change"));
}
