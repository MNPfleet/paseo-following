export type SheetMode = "quick" | "full" | null;

/** The sheet layer must not exist at all when it is closed. */
export function shouldMountSheet(mode: SheetMode): boolean {
  return mode !== null;
}

export function sheetTitle(mode: SheetMode): string {
  return mode === "full" ? "All agents" : "Quick pick";
}
