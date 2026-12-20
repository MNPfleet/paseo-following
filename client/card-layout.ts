/** Small, bounded cards so two open cards cannot push the composer away. */
export function cardMaxHeight(openCount: number, full = false): number {
  if (full) {
    const usable = footerMaxHeight() - 80;
    return openCount > 1 ? Math.floor(usable / 2) : usable;
  }
  const base = 300;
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

export function footerMaxHeight(): number {
  return 520;
}
