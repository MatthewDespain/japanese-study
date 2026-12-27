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
    padding: Math.max(0, Math.round(4 + (target - 40) / 3)),
    // Preserve the existing type sizes at 40px and above.
    fontScale: Math.min(1, 0.7 + (target - 20) * 0.015),
    // Expanded rows use their own free-flowing density and always fit their content.
    detailScale: (target + 130) / 200,
    compact: target < 40,
  }
}
