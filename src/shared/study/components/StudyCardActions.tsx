import { Flag, Pencil } from 'lucide-react'

export interface StudyCardActionProps {
  flagged: boolean
  disabled?: boolean
  onFlag: () => void
  onEdit: () => void
}

/** Sibling controls, never nested inside the flashcard flip button. */
export default function StudyCardActions({ flagged, disabled, onFlag, onEdit }: StudyCardActionProps) {
  return <div className="study-card-actions" role="group" aria-label="Flashcard actions">
    <button type="button" className={`secondary-button study-card-action${flagged ? ' study-card-flagged' : ''}`} aria-label={flagged ? 'Remove flashcard flag' : 'Flag flashcard'} title={flagged ? 'Remove flag' : 'Flag flashcard'} aria-pressed={flagged} disabled={disabled} onClick={onFlag}><Flag size={17} fill={flagged ? 'currentColor' : 'none'} /></button>
    <button type="button" className="secondary-button study-card-action" aria-label="Edit vocabulary" title="Edit vocabulary" aria-haspopup="dialog" disabled={disabled} onClick={onEdit}><Pencil size={17} /></button>
  </div>
}
