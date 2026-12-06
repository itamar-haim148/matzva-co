/** Echo untrusted text (a query or path) inside Markdown/plain text safely: no newlines or control
 * characters (no new headings/lines), no backticks, capped length, wrapped in an inline code span. */
export function echoText(s: unknown, max = 120): string {
  const t = String(s ?? "")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}`]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return "`" + (t || " ") + "`";
}
