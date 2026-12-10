import type { APIRoute } from "astro";
import { adminEndpoint, adminJson, clearSession, requiredOwner } from "../../../lib/blog-admin/auth";

export const prerender = false;

export const POST: APIRoute = adminEndpoint((context) => {
  const settings = requiredOwner(context, true);
  clearSession(context.cookies, settings);
  return adminJson({ ok: true });
});
