import { localizedLocales } from "../../data/locales.mjs";

export { GET } from "../rss.xml";

export function getStaticPaths() {
  return localizedLocales.map((locale) => ({ params: { locale } }));
}
