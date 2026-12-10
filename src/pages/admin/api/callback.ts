import type { APIRoute } from "astro";
import { adminEndpoint, AdminError, adminRedirect, adminSettings, oauthCallback, setSession, takeOAuth } from "../../../lib/blog-admin/auth";
import { adminPath } from "../../../lib/blog-admin/locations";

export const prerender = false;

export const GET: APIRoute = adminEndpoint(async ({ cookies, url }) => {
  const settings = adminSettings();
  if (!settings) throw new AdminError(503, "관리자 설정이 필요합니다.");
  const pending = takeOAuth(cookies, settings, url.searchParams.get("state"));
  const code = url.searchParams.get("code");
  if (url.origin !== settings.origin || !pending) return adminRedirect("/admin/?login=failed");
  const destination = adminPath(pending.draft);
  const loginError = (status: "failed" | "forbidden") =>
    adminRedirect(destination + (pending.draft ? "&" : "?") + "login=" + status);
  if (!code) return loginError("failed");
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ client_id: settings.clientId, client_secret: settings.clientSecret,
      code, code_verifier: pending.verifier, redirect_uri: oauthCallback(settings) }),
    signal: AbortSignal.timeout(12_000),
  });
  const { access_token } = await response.json();
  if (!response.ok || typeof access_token !== "string") return loginError("failed");

  const profile = await fetch("https://api.github.com/user", {
    headers: { Authorization: "Bearer " + access_token, Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!profile.ok) return loginError("failed");
  if ((await profile.json()).id !== settings.ownerId) return loginError("forbidden");
  setSession(cookies, settings);
  return adminRedirect(destination);
});
