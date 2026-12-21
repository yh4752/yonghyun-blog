import type { APIRoute } from "astro";
import { adminEndpoint, adminJson, requestJson, requiredOwner } from "../../../lib/blog-admin/auth";
import { draftId, forEditor, getDraft, listDrafts, saveDraft } from "../../../lib/blog-admin/drafts";
import { getRepository } from "../../../lib/blog-admin/github";

export const prerender = false;

export const GET: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context);
  const { repo } = await getRepository(settings, "draft");
  const id = context.url.searchParams.get("id");
  const currentPage = Number(context.url.searchParams.get("page") ?? 1);
  if (id !== null) return adminJson(forEditor(await getDraft(repo, draftId(id))));
  const page = Number.isSafeInteger(currentPage) && currentPage > 0 ? currentPage : 1;
  return adminJson(await listDrafts(repo, page));
});

export const POST: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context, true);
  const input = await requestJson(context.request);
  const { repo } = await getRepository(settings, "draft");
  return adminJson(forEditor(await saveDraft(repo, input)));
});
