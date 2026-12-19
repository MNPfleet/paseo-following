/** Small, bounded cards so two open cards cannot push the composer away. */
export function cardMaxHeight(openCount: number, compact: boolean): number {
  const base = compact ? 260 : 320;
  if (openCount > 1) return Math.min(base, 190);
  return base;
}

const HEADER_AND_TITLE_HEIGHT = 76;

/** What remains for the card's scrollable content after its fixed header/title. */
export function contentMaxHeight(cardHeight: number): number {
  return Math.max(48, cardHeight - HEADER_AND_TITLE_HEIGHT);
}

/**
 * Rows of tail worth rendering: the open reply editor reserves space, so fewer
 * tail rows are mounted rather than letting the newest row be cut off.
 */
export function tailRowLimit(contentHeight: number, replyOpen: boolean): number {
  const reservedForReply = replyOpen ? 120 : 0;
  return Math.max(0, Math.floor((contentHeight - reservedForReply) / 20));
}

export function footerMaxHeight(compact: boolean): number {
  return compact ? 460 : 560;
}
