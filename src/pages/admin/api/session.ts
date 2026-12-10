import type { APIRoute } from "astro";
import { adminJson, adminSettings, isOwner } from "../../../lib/blog-admin/auth";

export const prerender = false;

export const GET: APIRoute = ({ cookies, url }) => {
  const settings = adminSettings();
  const signedIn = Boolean(settings && url.origin === settings.origin && isOwner(cookies, settings));
  return adminJson({ signedIn });
};
