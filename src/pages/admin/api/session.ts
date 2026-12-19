import type { APIRoute } from "astro";
import {
  AdminError, adminEndpoint, adminJson, adminSettings, hasHomeShortcut, isOwner,
  requestJson, requiredOwner, setHomeShortcut,
} from "../../../lib/blog-admin/auth";

export const prerender = false;

export const GET: APIRoute = ({ cookies, url }) => {
  const settings = adminSettings();
  if (!settings || url.origin !== settings.origin) return adminJson({ signedIn: false, pinned: false });
  return adminJson({ signedIn: isOwner(cookies, settings), pinned: hasHomeShortcut(cookies, settings) });
};

export const POST: APIRoute = adminEndpoint(async context => {
  const settings = requiredOwner(context, true);
  const input = await requestJson(context.request);
  if (!input || typeof input !== "object" || !("pinned" in input) || typeof input.pinned !== "boolean") {
    throw new AdminError(400, "홈 메뉴 설정을 확인해 주세요.");
  }
  setHomeShortcut(context.cookies, settings, input.pinned);
  return adminJson({ pinned: input.pinned });
});
