import type { APIRoute } from "astro";
import { adminEndpoint, adminJson, requestJson, requiredOwner } from "../../../lib/blog-admin/auth";
import { forEditor } from "../../../lib/blog-admin/drafts";
import { openRevision } from "../../../lib/blog-admin/publish";
import { postKey } from "../../../lib/blog-admin/published";

export const prerender = false;

export const POST: APIRoute = adminEndpoint(async context => {
  const settings = requiredOwner(context, true);
  const key = postKey(await requestJson(context.request));
  return adminJson(forEditor(await openRevision(settings, key)));
});
