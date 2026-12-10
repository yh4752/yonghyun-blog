export function isDraftId(id: unknown): id is string {
  return typeof id === "string" && /^\d{4}-\d{2}-\d{2}-[a-f\d]{16}$/.test(id);
}

export function adminPath(draft?: string) {
  return draft ? "/admin/?draft=" + encodeURIComponent(draft) : "/admin/";
}
