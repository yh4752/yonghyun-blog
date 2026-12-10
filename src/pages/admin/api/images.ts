import type { APIRoute } from "astro";
import { adminEndpoint, adminJson, requestBytes, requiredOwner } from "../../../lib/blog-admin/auth";
import { draftId, maxImageBytes, uploadImage } from "../../../lib/blog-admin/drafts";
import { getRepository } from "../../../lib/blog-admin/github";

export const prerender = false;

export const POST: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context, true);
  const id = draftId(context.url.searchParams.get("id"));
  const bytes = await requestBytes(context.request, maxImageBytes);
  const { repo } = await getRepository(settings, "draft");
  return adminJson({ path: await uploadImage(repo, id, bytes) }, 201);
});
