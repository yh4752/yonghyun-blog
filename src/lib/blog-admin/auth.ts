import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { APIContext, AstroCookies } from "astro";
import { isDraftId } from "./locations";

const sessionCookie = "blog_admin";
const oauthCookie = "blog_admin_oauth";
const sessionSeconds = 8 * 60 * 60;
const shortcutCookie = "blog_admin_shortcut";
const shortcutSeconds = 90 * 24 * 60 * 60;
const oauthSeconds = 10 * 60;

export class AdminError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function adminSettings() {
  const env = process.env;
  const secret = env.BLOG_ADMIN_SESSION_SECRET;
  const clientId = env.BLOG_ADMIN_GITHUB_CLIENT_ID;
  const clientSecret = env.BLOG_ADMIN_GITHUB_CLIENT_SECRET;
  const ownerId = env.BLOG_ADMIN_OWNER_ID;
  const appOrigin = env.BLOG_ADMIN_ORIGIN;
  const installationId = env.BLOG_ADMIN_GITHUB_INSTALLATION_ID;
  const privateKey = env.BLOG_ADMIN_GITHUB_PRIVATE_KEY_BASE64;
  const draftRepo = env.BLOG_ADMIN_DRAFT_REPO;
  const publicRepo = env.BLOG_ADMIN_PUBLIC_REPO;

  if (!secret || secret.length < 32 || !clientId || !clientSecret || !/^[1-9]\d*$/.test(ownerId ?? "")
    || !installationId || !privateKey || !draftRepo || !publicRepo || !appOrigin) return null;
  const repoPattern = /^[\w-]+\/[a-z\d_.-]+$/i;
  if (!repoPattern.test(draftRepo) || !repoPattern.test(publicRepo) || draftRepo.toLowerCase() === publicRepo.toLowerCase()
    || draftRepo.split("/")[0].toLowerCase() !== publicRepo.split("/")[0].toLowerCase()
    || !/^[1-9]\d*$/.test(installationId)) return null;

  try {
    const origin = new URL(appOrigin);
    const isLocal = import.meta.env?.DEV && ["localhost", "127.0.0.1"].includes(origin.hostname);
    if (origin.origin !== appOrigin || (origin.protocol !== "https:" && !(origin.protocol === "http:" && isLocal))) return null;
    return { secret, clientId, clientSecret, ownerId: Number(ownerId), origin: origin.origin,
      secure: origin.protocol === "https:", installationId, privateKey, draftRepo, publicRepo };
  } catch {
    return null;
  }
}

export type AdminSettings = NonNullable<ReturnType<typeof adminSettings>>;

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function equal(first: string, second: string) {
  const left = Buffer.from(first);
  const right = Buffer.from(second);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sign(secret: string, body: string) {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signedValue(secret: string, data: Record<string, string | number>) {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return body + "." + sign(secret, body);
}

export function readSignedValue(secret: string, token?: string) {
  if (!token || token.length > 2048) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined || !equal(sign(secret, body), signature)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    return Number.isSafeInteger(data.exp) && data.exp > nowSeconds() ? data : null;
  } catch {
    return null;
  }
}

function options(settings: AdminSettings, maxAge = 0) {
  return { path: "/admin", httpOnly: true, secure: settings.secure, sameSite: "lax" as const, maxAge };
}

export function isOwner(cookies: AstroCookies, settings: AdminSettings) {
  const session = readSignedValue(settings.secret, cookies.get(sessionCookie)?.value);
  return session?.kind === "session" && session.id === settings.ownerId;
}

export function setSession(cookies: AstroCookies, settings: AdminSettings) {
  cookies.set(sessionCookie, signedValue(settings.secret, {
    kind: "session", id: settings.ownerId, exp: nowSeconds() + sessionSeconds,
  }), options(settings, sessionSeconds));
}

// This preference can show the login link, but can never satisfy isOwner().
export function hasHomeShortcut(cookies: AstroCookies, settings: AdminSettings) {
  const shortcut = readSignedValue(settings.secret, cookies.get(shortcutCookie)?.value);
  return shortcut?.kind === "shortcut" && shortcut.id === settings.ownerId;
}

export function setHomeShortcut(cookies: AstroCookies, settings: AdminSettings, pinned: boolean) {
  if (!pinned) {
    cookies.delete(shortcutCookie, options(settings));
    return;
  }
  cookies.set(shortcutCookie, signedValue(settings.secret, {
    kind: "shortcut", id: settings.ownerId, exp: nowSeconds() + shortcutSeconds,
  }), options(settings, shortcutSeconds));
}

export function clearSession(cookies: AstroCookies, settings: AdminSettings) {
  setHomeShortcut(cookies, settings, false);
  cookies.delete(sessionCookie, options(settings));
}

export function oauthCallback(settings: AdminSettings) {
  return settings.origin + "/admin/api/callback";
}

export function beginOAuth(cookies: AstroCookies, settings: AdminSettings, draft?: string | null) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  cookies.set(oauthCookie, signedValue(settings.secret, {
    kind: "oauth", state, verifier, exp: nowSeconds() + oauthSeconds,
    ...(isDraftId(draft) ? { draft } : {}),
  }), options(settings, oauthSeconds));
  const target = new URL("https://github.com/login/oauth/authorize");
  target.search = new URLSearchParams({
    client_id: settings.clientId, redirect_uri: oauthCallback(settings), state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256", allow_signup: "false",
  }).toString();
  return target;
}

export function takeOAuth(cookies: AstroCookies, settings: AdminSettings, state: string | null) {
  const pending = readSignedValue(settings.secret, cookies.get(oauthCookie)?.value);
  cookies.delete(oauthCookie, options(settings));
  if (pending?.kind !== "oauth" || !state || !equal(pending.state, state)) return null;
  return { verifier: pending.verifier as string, draft: isDraftId(pending.draft) ? pending.draft : undefined };
}

export function requiredOwner(context: APIContext, write = false) {
  const settings = adminSettings();
  if (!settings) throw new AdminError(503, "관리자 설정이 필요합니다.");
  if (!isOwner(context.cookies, settings)) throw new AdminError(401, "GitHub에 다시 로그인해 주세요.");
  if (write && context.request.headers.get("origin") !== settings.origin) {
    throw new AdminError(403, "관리자 화면에서 요청을 다시 시도해 주세요.");
  }
  return settings;
}

export function adminHeaders() {
  return {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  };
}

export function adminJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: adminHeaders() });
}

export function adminRedirect(to: string) {
  return new Response(null, { status: 303, headers: { ...adminHeaders(), Location: to } });
}

export function adminEndpoint(handler: (context: APIContext) => Promise<Response> | Response) {
  return async (context: APIContext) => {
    try {
      return await handler(context);
    } catch (error) {
      if (error instanceof AdminError) return adminJson({ error: error.message }, error.status);
      console.error("Blog admin request failed", error instanceof Error ? error.name : "Unknown error");
      return adminJson({ error: "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);
    }
  };
}

export async function requestBytes(request: Request, bytes: number) {
  if (Number(request.headers.get("content-length")) > bytes) throw new AdminError(413, "요청 크기 제한을 초과했습니다.");
  const reader = request.body?.getReader();
  if (!reader) throw new AdminError(400, "요청 본문이 비어 있습니다.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    total += result.value.byteLength;
    if (total > bytes) {
      await reader.cancel();
      throw new AdminError(413, "요청 크기 제한을 초과했습니다.");
    }
    chunks.push(result.value);
  }
  return Buffer.concat(chunks);
}

export async function requestJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    throw new AdminError(415, "JSON 요청이 필요합니다.");
  }
  const bytes = await requestBytes(request, 512 * 1024);
  try {
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    throw new AdminError(400, "요청 형식을 확인해 주세요.");
  }
}
