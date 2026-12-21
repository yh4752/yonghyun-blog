import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { localizePost, sourceDigest, splitPost, translationLocales } from "../src/lib/post-translations.mjs";

const sourceDir = "src/content/blog";
const outputDir = "src/content/blog-translations";
const markdownFile = /\.mdx?$/;

async function readIfPresent(path) {
  return readFile(path, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
}

async function checkTranslations(project, prune) {
  const projects = project ? [project] : (await readdir(sourceDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const problems = [];
  for (const name of projects) {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error("Invalid project slug: " + name);
    const files = (await readdir(join(sourceDir, name))).filter((file) => markdownFile.test(file));
    const published = new Set();
    for (const file of files) {
      const source = await readFile(join(sourceDir, name, file), "utf8");
      if (splitPost(source).fields.draft !== false) continue;
      published.add(file);
      for (const locale of translationLocales) {
        const path = join(outputDir, locale, name, file);
        const current = await readIfPresent(path);
        if (current) {
          const { fields, body } = splitPost(current);
          if (fields.translationLocale === locale && fields.translationSource === sourceDigest(source)
            && typeof fields.title === "string" && fields.title.trim()
            && typeof fields.summary === "string" && fields.summary.trim() && body.trim()) continue;
        }
        problems.push("Missing or stale: " + path);
      }
    }
    for (const locale of translationLocales) {
      const dir = join(outputDir, locale, name);
      const outputs = await readdir(dir).catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return [];
      });
      for (const file of outputs.filter((entry) => markdownFile.test(entry) && !published.has(entry))) {
        const path = join(dir, file);
        if (prune) await unlink(path);
        else problems.push("No published source: " + path);
      }
    }
  }
  if (problems.length) throw new Error("Post translation check failed:\n" + problems.join("\n"));
}

try {
  const { values } = parseArgs({ options: {
    check: { type: "boolean" }, project: { type: "string" },
    prune: { type: "boolean" }, post: { type: "string" },
    en: { type: "string" }, ja: { type: "string" },
  } });
  if (values.post) {
    const match = values.post.normalize("NFC").match(/^([a-z0-9-]+)\/([\p{L}\p{N}_-]+\.md)$/u);
    if (!match || !values.en || !values.ja || values.check || values.project || values.prune) {
      throw new Error("Usage: npm run translate:posts -- --post <project/file.md> --en <en.md> --ja <ja.md>");
    }
    const [, project, file] = match;
    const source = await readFile(join(sourceDir, project, file), "utf8");
    if (splitPost(source).fields.draft !== false) throw new Error("Only published sources can use this command.");
    const outputs = await Promise.all(translationLocales.map(async (locale) => {
      const { fields, body } = splitPost(await readFile(values[locale], "utf8"));
      if (typeof fields.title !== "string" || !fields.title.trim()
        || typeof fields.summary !== "string" || !fields.summary.trim() || !body.trim()) {
        throw new Error("Required translation fields: " + locale + " title, summary, and body.");
      }
      return {
        path: join(outputDir, locale, project, file),
        content: localizePost(source, project, locale, { title: fields.title, summary: fields.summary, body }),
      };
    }));
    for (const { path, content } of outputs) {
      await mkdir(dirname(path), { recursive: true });
      const temp = path + "." + process.pid + ".tmp";
      await writeFile(temp, content);
      await rename(temp, path);
    }
  } else {
    if (values.en || values.ja) throw new Error("--en and --ja require --post.");
    await checkTranslations(values.project, values.prune);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
