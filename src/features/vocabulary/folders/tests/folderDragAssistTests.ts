import { retainHoverBranches, canHoverExpand, dragEdgeSpeed, clippedDragEdgeSpeed, MAX_DRAG_SCROLL_SPEED, FOLDER_HOVER_DELAY_MS, DRAG_EDGE_SIZE } from '../../../../shared/folders/folderDragAssist'

export function runFolderDragAssistTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(`FAIL: ${label}`) }
  }
  check('Top edge', dragEdgeSpeed(100, 100, 400) === -MAX_DRAG_SCROLL_SPEED)
  check('Bottom edge', dragEdgeSpeed(400, 100, 400) === MAX_DRAG_SCROLL_SPEED)
  check('Middle', dragEdgeSpeed(250, 100, 400) === 0)
  check('Outside above', dragEdgeSpeed(99, 100, 400) === 0)
  check('Outside below', dragEdgeSpeed(401, 100, 400) === 0)
  check('Empty bounds', dragEdgeSpeed(100, 100, 100) === 0)
  const edge = Math.min(DRAG_EDGE_SIZE, 150)
  check('Half speed', Math.abs(dragEdgeSpeed(100 + edge / 2, 100, 400) + MAX_DRAG_SCROLL_SPEED / 2) < 1e-8)
  check('Short visible area', dragEdgeSpeed(110, 100, 120) === 0)
  check('Vocabulary navigation even if invalid drop', canHoverExpand(true, false, true, false, false))
  check('Valid folder drag', canHoverExpand(true, false, false, true, true))
  check('Invalid folder drag', !canHoverExpand(true, false, false, true, false))
  check('No children', !canHoverExpand(false, false, true, false, false))
  check('Already expanded', !canHoverExpand(true, true, true, false, false))
  check('No drag', !canHoverExpand(true, false, false, false, true))
  check('Hover delay', Number.isFinite(FOLDER_HOVER_DELAY_MS) && FOLDER_HOVER_DELAY_MS >= 0)
  check('Hovering opened row retains it', retainHoverBranches(['a'], ['a']).join() === 'a')
  check('Hovering descendant retains ancestor', retainHoverBranches(['a'], ['a', 'b']).join() === 'a')
  check('Leaving nested branch retains outer branch', retainHoverBranches(['a', 'b'], ['a', 'c']).join() === 'a')
  check('Leaving entire branch collapses it', retainHoverBranches(['a', 'b'], ['c']).length === 0)
  check('Leaving explorer collapses temporary branches', retainHoverBranches(['a'], []).length === 0)
  check('Unclipped first row does not scroll', clippedDragEdgeSpeed(102, 100, 400, 100, 500) === 0)
  check('Unclipped last row does not scroll', clippedDragEdgeSpeed(398, 100, 400, 0, 400) === 0)
  check('Clipped upper edge scrolls', clippedDragEdgeSpeed(100 + edge / 2, 100, 400, 0, 500) < 0)
  check('Clipped lower edge scrolls', clippedDragEdgeSpeed(400 - edge / 2, 100, 400, 0, 500) > 0)
  check('Outside configured edge remains stable', clippedDragEdgeSpeed(100 + edge, 100, 400, 0, 500) === 0)
  return { passed, failed }
}
