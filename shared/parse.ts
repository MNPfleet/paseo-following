export const TO_USAGE = "Usage: /to <alias> <message>";

export type ParseRouteArgsResult =
  | { ok: true; alias: string; message: string }
  | { ok: false; error: string };

/**
 * Parses the text after `/to` into an alias and a message.
 * Leading `@` on the alias is accepted and stripped; the message keeps internal whitespace.
 */
export function parseRouteArgs(raw: string): ParseRouteArgsResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: TO_USAGE };
  }
  const match = /^(\S+)\s+([\s\S]*)$/.exec(trimmed);
  if (!match) {
    return { ok: false, error: TO_USAGE };
  }
  const alias = match[1].replace(/^@+/, "").trim();
  const message = match[2].trim();
  if (alias.length === 0 || message.length === 0) {
    return { ok: false, error: TO_USAGE };
  }
  return { ok: true, alias, message };
}
