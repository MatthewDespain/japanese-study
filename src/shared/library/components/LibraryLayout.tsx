import { layoutPixels } from '../../settings/appearance/appearanceRuntime'
import { useId } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { libraryRowMetrics } from '../rowDensity'
import { useLibraryScrollMemory } from '../useLibraryViewport'
import type { LibraryModule } from '../libraryViewportPreferences'

import { DEFAULT_FOLDER_WIDTH, MIN_FOLDER_WIDTH, MAX_FOLDER_WIDTH, folderPanePreferences, useFolderPaneWidth } from '../../folders/folderPanePreferences'

interface LibraryLayoutProps {
  folderPane: ReactNode
  children: ReactNode
  folderPaneId?: string
  rowHeight?: number
  libraryModule?: LibraryModule
}

type LibraryLayoutStyle = CSSProperties & {
  '--library-folder-width': string
  '--library-row-height'?: string
  '--library-row-padding'?: string
  '--library-row-font-scale'?: number
  '--library-detail-density'?: number
  '--library-detail-font-scale'?: number
}

export default function LibraryLayout({ folderPane, children, folderPaneId, rowHeight, libraryModule }: LibraryLayoutProps) {
  useLibraryScrollMemory(libraryModule)
  const generatedId = useId()
  const paneId = folderPaneId ?? generatedId
  const width = useFolderPaneWidth()
  const metrics = rowHeight === undefined ? undefined : libraryRowMetrics(rowHeight)
  const layoutStyle: LibraryLayoutStyle = {
    '--library-folder-width': `${width}px`,
    '--library-row-height': rowHeight === undefined ? undefined : `${metrics?.rowHeight}px`,
    '--library-row-padding': rowHeight === undefined ? undefined : `${metrics?.padding}px`,
    '--library-row-font-scale': metrics?.fontScale,
    '--library-detail-density': metrics?.detailScale,
    '--library-detail-font-scale': metrics?.detailFontScale,
  }

  function resize(next: number, save = true) {
    folderPanePreferences.setWidth(next, save)
  }

  function releasePointer(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  return (
    <div className="library-layout" style={layoutStyle} data-resize-rows={rowHeight === undefined ? undefined : ''}>
      <div className="library-folder-pane" id={paneId}>
        {folderPane}
        <div
          className="library-folder-resize-handle"
          role="separator"
          aria-label="Resize folders pane"
          aria-orientation="vertical"
          aria-controls={paneId}
          aria-valuemin={MIN_FOLDER_WIDTH}
          aria-valuemax={MAX_FOLDER_WIDTH}
          aria-valuenow={width}
          aria-valuetext={`${width} pixels preferred width`}
          tabIndex={0}
          title="Drag to resize folders; double-click to reset"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return
            event.preventDefault()
            event.currentTarget.focus()
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
            const pane = event.currentTarget.parentElement
            if (!pane) return
            const left = pane.getBoundingClientRect().left
            const layoutWidth = pane.parentElement?.clientWidth ?? 1200
            resize(Math.min(layoutPixels(event.clientX - left), layoutWidth * 0.45), false)
          }}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onLostPointerCapture={folderPanePreferences.persist}
          onDoubleClick={() => resize(DEFAULT_FOLDER_WIDTH)}
          onKeyDown={event => {
            const step = event.shiftKey ? 50 : 10
            switch (event.key) {
              case 'ArrowLeft': resize(width - step); break
              case 'ArrowRight': resize(width + step); break
              case 'Home': resize(MIN_FOLDER_WIDTH); break
              case 'End': resize(MAX_FOLDER_WIDTH); break
              default: return
            }
            event.preventDefault()
          }}
        />
      </div>
      <div className="library-content">{children}</div>
    </div>
  )
}
