export const SKIM_CARD_HEIGHT = 300;
const FOOTER_CHROME = 80;

/** Skim stays compact; Full takes the footer budget, or half of it for two cards. */
export function cardHeightFor(
  openCount: number,
  mode: "skim" | "full",
  footerBudget = footerMaxHeight(),
): number {
  if (mode === "full") {
    const usable = footerBudget - FOOTER_CHROME;
    return openCount > 1 ? Math.floor(usable / 2) : usable;
  }
  return openCount > 1 ? Math.min(SKIM_CARD_HEIGHT, 220) : SKIM_CARD_HEIGHT;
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
