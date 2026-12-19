/** Small, bounded cards so two open cards cannot push the composer away. */
export function cardMaxHeight(openCount: number, compact: boolean): number {
  const base = compact ? 220 : 300;
  if (openCount > 1) return Math.min(base, 150);
  return base;
}

/** The scrolling message area inside a card, after header/summary/reply controls. */
export function messageListMaxHeight(cardHeight: number): number {
  return Math.max(48, cardHeight - 120);
}

export function footerMaxHeight(compact: boolean): number {
  return compact ? 360 : 480;
}
