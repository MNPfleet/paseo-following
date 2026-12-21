export const SEND_SHEET_TITLE = "Send to";

/** The sheet layer must not exist at all when it is closed. */
export function shouldMountSheet(open: boolean): boolean {
  return open;
}
