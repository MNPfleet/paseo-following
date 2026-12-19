/** Small, bounded cards so two open cards cannot push the composer away. */
export function cardMaxHeight(openCount: number, compact: boolean): number {
  const base = compact ? 300 : 360;
  if (openCount > 1) return Math.min(base, 220);
  return base;
}

const FIXED_CHROME_HEIGHT = 168;

/** Header, title, pill row and bottom row stay fixed; the middle scrolls. */
export function fixedChromeHeight(): number {
  return FIXED_CHROME_HEIGHT;
}

export function middleMaxHeight(
  cardHeight: number,
  replyOpen = false,
  menuOpen = false,
): number {
  const reserved = (replyOpen ? 40 : 0) + (menuOpen ? 32 : 0);
  return Math.max(48, cardHeight - FIXED_CHROME_HEIGHT - reserved);
}

/** Rows of tail worth rendering inside the middle, leaving room for the reply editor. */
export function tailRowLimit(middleHeight: number, replyOpen: boolean): number {
  const reservedForReply = replyOpen ? 80 : 0;
  return Math.max(0, Math.floor((middleHeight - reservedForReply) / 20));
}

export function footerMaxHeight(compact: boolean): number {
  return compact ? 520 : 620;
}
