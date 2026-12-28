/** Shared Library row-height policy. The value is a target, never a clipping limit. */
export const MIN_LIBRARY_ROW_HEIGHT = 20
export const MAX_LIBRARY_ROW_HEIGHT = 100
export const DEFAULT_LIBRARY_ROW_HEIGHT = 70
export const LIBRARY_ROW_HEIGHT_STEP = 2

export function libraryRowMetrics(height: number) {
  const target = Number.isFinite(height)
    ? Math.max(MIN_LIBRARY_ROW_HEIGHT, Math.min(MAX_LIBRARY_ROW_HEIGHT, height))
    : DEFAULT_LIBRARY_ROW_HEIGHT
  return {
    target,
    // A 20px physical row cannot fit readable Japanese and ruby with breathing room.
    rowHeight: target < 40 ? Math.round(30 + (target - 20) * 0.45) : target,
    padding: target < 40 ? 3 : Math.round(4 + (target - 40) / 3),
    // Preserve the existing type sizes at 40px and above.
    fontScale: target < 40 ? 0.6 + (target - 20) * 0.02 : 1,
    // Above 40px only spacing changes; below 40px only text size changes.
    detailScale: (Math.max(target, 40) + 130) / 200,
    detailFontScale: target < 40 ? 0.8 + (target - 20) * 0.01 : 1,
    compact: target < 40,
  }
}
