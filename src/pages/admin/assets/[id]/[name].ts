import type { APIRoute } from "astro";
import { AdminError, adminEndpoint, adminHeaders, requiredOwner } from "../../../../lib/blog-admin/auth";
import { checkedImage, draftId, getDraft, readImage } from "../../../../lib/blog-admin/drafts";
import { getRepository } from "../../../../lib/blog-admin/github";
import { postPaths } from "../../../../lib/blog-admin/published";

export const prerender = false;

export const GET: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context);
  const id = draftId(context.params.id);
  const { repo } = await getRepository(settings, "draft");
  const name = context.params.name ?? "";
  const { bytes, type } = await readImage(repo, id, name).catch(async error => {
    if (!(error instanceof AdminError && error.status === 404) || !/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(name)) throw error;
    const { target } = await getDraft(repo, id);
    if (!target) throw error;
    const { repo: published } = await getRepository(settings, "public");
    return checkedImage(await published.file(postPaths(target).at(-1)!.image(name)), name);
  });
  return new Response(new Uint8Array(bytes), { headers: { ...adminHeaders(), "Content-Type": type } });
});
