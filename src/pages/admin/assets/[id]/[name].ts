import type { APIRoute } from "astro";
import { adminEndpoint, adminHeaders, requiredOwner } from "../../../../lib/blog-admin/auth";
import { draftId, readImage } from "../../../../lib/blog-admin/drafts";
import { getRepository } from "../../../../lib/blog-admin/github";

export const prerender = false;

export const GET: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context);
  const id = draftId(context.params.id);
  const { repo } = await getRepository(settings, "draft");
  const { bytes, type } = await readImage(repo, id, context.params.name ?? "");
  return new Response(new Uint8Array(bytes), { headers: { ...adminHeaders(), "Content-Type": type } });
});
