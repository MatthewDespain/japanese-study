/** Shared Text Size slider: 60 retains the original 60px row typography.
 * All quantities vary linearly; the row is a minimum target, never a clipping limit. */
export const MIN_LIBRARY_ROW_HEIGHT = 20
export const MAX_LIBRARY_ROW_HEIGHT = 80
export const DEFAULT_LIBRARY_ROW_HEIGHT = 60
export const LIBRARY_ROW_HEIGHT_STEP = 2

export function libraryRowMetrics(height: number) {
  const target = Number.isFinite(height)
    ? Math.max(MIN_LIBRARY_ROW_HEIGHT, Math.min(MAX_LIBRARY_ROW_HEIGHT, height))
    : DEFAULT_LIBRARY_ROW_HEIGHT
  const fontScale = (target + 40) / 100
  return {
    target,
    // Keep 30px at the compact end to accommodate ruby annotations.
    rowHeight: 60 + (target - 60) * 0.75,
    padding: 11 + (target - 60) * 0.2,
    fontScale,
    detailScale: fontScale,
    detailFontScale: fontScale,
  }
}
