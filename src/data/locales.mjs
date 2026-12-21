export const localizedLocales = /** @type {const} */ (["en", "ja"]);
export const locales = /** @type {const} */ (["ko", ...localizedLocales]);
export const languageNames = { ko: "한국어", en: "English", ja: "日本語" };

/** @param {string} pathname */
export function getLocale(pathname) {
  const prefix = pathname.split("/")[1];
  return prefix === "en" || prefix === "ja" ? prefix : "ko";
}

/** @param {string} path @param {(typeof locales)[number]} locale */
export function localPath(path, locale) {
  const unprefixed = path.replace(/^\/(?:en|ja)(?=\/|[?#]|$)/, "") || "/";
  if (locale === "ko") return unprefixed.startsWith("/") ? unprefixed : "/" + unprefixed;
  return "/" + locale + (unprefixed.startsWith("/") ? unprefixed : "/" + unprefixed);
}
