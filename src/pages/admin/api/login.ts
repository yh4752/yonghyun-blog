import type { APIRoute } from "astro";
import { adminEndpoint, AdminError, adminRedirect, adminSettings, beginOAuth } from "../../../lib/blog-admin/auth";
import { adminPath, isDraftId } from "../../../lib/blog-admin/locations";

export const prerender = false;

export const GET: APIRoute = adminEndpoint(({ cookies, url }) => {
  const settings = adminSettings();
  if (!settings) throw new AdminError(503, "관리자 설정이 필요합니다.");
  const draft = url.searchParams.get("draft");
  if (url.origin !== settings.origin) return adminRedirect(settings.origin + adminPath(isDraftId(draft) ? draft : undefined));
  return adminRedirect(beginOAuth(cookies, settings, draft).toString());
});
