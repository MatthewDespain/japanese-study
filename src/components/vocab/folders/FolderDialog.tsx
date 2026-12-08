import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

import '../../../styles/folderDialogs.css'

interface FolderDialogProps {
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
}

export default function FolderDialog({
  title,
  description,
  children,
  onClose
}: FolderDialogProps) {

  const dialogRef =
    useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) {
      dialog.showModal()
    }

    return () => {
      if (dialog?.open) {
        dialog.close()
      }
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="folder-dialog"
      aria-labelledby="folder-dialog-title"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="folder-dialog-header">
        <div>
          <h2 id="folder-dialog-title">
            {title}
          </h2>

          {description && (
            <p>{description}</p>
          )}
        </div>

        <button
          type="button"
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>

      {children}
    </dialog>
  )
}