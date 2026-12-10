import type { APIRoute } from "astro";
import { adminEndpoint, AdminError, adminJson, requestJson, requiredOwner } from "../../../lib/blog-admin/auth";
import { asRecord, draftId, requiredRevision } from "../../../lib/blog-admin/drafts";
import { mergePublication, publicationStatus, requestPublication } from "../../../lib/blog-admin/publish";

export const prerender = false;

export const GET: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context);
  return adminJson(await publicationStatus(settings, draftId(context.url.searchParams.get("id"))));
});

export const POST: APIRoute = adminEndpoint(async (context) => {
  const settings = requiredOwner(context, true);
  const input = asRecord(await requestJson(context.request));
  const id = draftId(input.id);
  if (input.action === "publish") return adminJson(await requestPublication(settings, id, requiredRevision(input.revision)));
  if (input.action === "merge") return adminJson(await mergePublication(settings, id, requiredRevision(input.head)));
  throw new AdminError(400, "발행 작업을 확인해 주세요.");
});
