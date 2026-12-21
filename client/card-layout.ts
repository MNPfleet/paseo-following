export const SKIM_CARD_HEIGHT = 300;
export const SKIM_CARD_HEIGHT_MULTI = 220;
export const FIXED_CHROME_HEIGHT = 168;
export const FOOTER_CHROME_HEIGHT = 80;
export const FOOTER_MAX_HEIGHT = 520;

/** Skim stays compact; Full takes the footer budget, or half of it for two cards. */
export function cardHeightFor(
  openCount: number,
  mode: "skim" | "full",
  footerBudget = FOOTER_MAX_HEIGHT,
): number {
  if (mode === "full") {
    const usable = footerBudget - FOOTER_CHROME_HEIGHT;
    return openCount > 1 ? Math.floor(usable / 2) : usable;
  }
  return openCount > 1
    ? Math.min(SKIM_CARD_HEIGHT, SKIM_CARD_HEIGHT_MULTI)
    : SKIM_CARD_HEIGHT;
}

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
  return FOOTER_MAX_HEIGHT;
}

/** Quick-pick list height: content-sized, clamped to the sheet's 80% budget. */
export function quickPickListMaxHeight(screenHeight: number, itemCount: number): number {
  const content = Math.max(1, itemCount) * 44;
  const available = Math.floor(screenHeight * 0.8) - 180;
  return Math.max(88, Math.min(content, available));
}
