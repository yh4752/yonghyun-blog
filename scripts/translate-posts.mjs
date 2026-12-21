import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { cloudTranslator, planPostTranslation, sourceDigest, splitPost, translationLocales } from "../src/lib/post-translations.mjs";

const sourceDir = "src/content/blog";
const outputDir = "src/content/blog-translations";

export async function translatePosts({ check = false, project, translate } = {}) {
  const projects = project ? [project] : (await readdir(sourceDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const problems = [];
  for (const name of projects) {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error("Invalid project slug: " + name);
    const files = await readdir(join(sourceDir, name));
    const published = new Set();
    for (const file of files.filter((entry) => /\.mdx?$/.test(entry))) {
      const source = await readFile(join(sourceDir, name, file), "utf8");
      if (splitPost(source).fields.draft !== false) continue;
      published.add(file);
      const stale = [];
      for (const locale of translationLocales) {
        const path = join(outputDir, locale, name, file);
        const current = await readFile(path, "utf8").catch((error) => {
          if (error.code !== "ENOENT") throw error;
          return null;
        });
        if (current) {
          const { fields, body } = splitPost(current);
          if (fields.translationLocale === locale && fields.translationSource === sourceDigest(source)
            && typeof fields.title === "string" && fields.title.trim()
            && typeof fields.summary === "string" && fields.summary.trim() && body.trim()) continue;
        }
        stale.push({ locale, path });
      }
      if (stale.length === 0) continue;
      if (check) {
        problems.push(...stale.map(({ path }) => "Missing or stale: " + path));
        continue;
      }
      if (!file.endsWith(".md")) throw new Error("Automatic translation requires Markdown: " + file);
      translate ??= cloudTranslator(process.env.BLOG_TRANSLATION_API_KEY);
      const translations = await Promise.all(stale.map(async ({ locale, path }) => {
        const plan = planPostTranslation(source, name, locale);
        return { path, content: plan.render(await translate(plan.units, locale)) };
      }));
      for (const { path, content } of translations) {
        await mkdir(dirname(path), { recursive: true });
        const temp = path + "." + process.pid + ".tmp";
        await writeFile(temp, content);
        await rename(temp, path);
      }
      console.log("Translated " + name + "/" + file);
    }
    for (const locale of translationLocales) {
      const dir = join(outputDir, locale, name);
      const outputs = await readdir(dir).catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return [];
      });
      for (const file of outputs.filter((entry) => /\.mdx?$/.test(entry) && !published.has(entry))) {
        const path = join(dir, file);
        if (check) problems.push("No published source: " + path);
        else await unlink(path);
      }
    }
  }
  if (problems.length) throw new Error("Post translation check failed:\n" + problems.join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const index = args.indexOf("--project");
  if (index >= 0 && !args[index + 1]) throw new Error("--project requires a project slug.");
  await translatePosts({ check: args.includes("--check"), project: index >= 0 ? args[index + 1] : undefined });
}
