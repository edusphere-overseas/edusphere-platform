/**
 * Only same-site paths are allowed after sign-in (no links to other websites).
 * Browsers drop tabs and line breaks from addresses, so "/\t/evil.com" would become "//evil.com"
 * (another website): any whitespace, control character or backslash is refused, and the result
 * must still be on this site once it is read as an address.
 */
export function safeNext(next: unknown, fallback = "/portal") {
  const value = typeof next === "string" ? next : "";
  if (!value.startsWith("/") || value.startsWith("//") || value.length > 2000) return fallback;
  if (/[\s\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const base = "https://same-site.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
