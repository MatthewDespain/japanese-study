import { Flag, Pencil, ChartNoAxesCombined } from 'lucide-react'

export interface StudyCardActionProps {
  editLabel?: string
  flagged: boolean
  disabled?: boolean
  onFlag?: () => void
  onEdit: () => void
  onProgress: () => void
}

/** Sibling controls, never nested inside the flashcard flip button. */
export default function StudyCardActions({ editLabel = 'Edit entry', flagged, disabled, onFlag, onEdit, onProgress }: StudyCardActionProps) {
  return <div className="study-card-actions" role="group" aria-label="Flashcard actions">
    {onFlag && <button type="button" className={`secondary-button study-card-action${flagged ? ' study-card-flagged' : ''}`} aria-label={flagged ? 'Remove flashcard flag' : 'Flag flashcard'} title={flagged ? 'Remove flag' : 'Flag flashcard'} aria-pressed={flagged} disabled={disabled} onClick={onFlag}><Flag size={17} fill={flagged ? 'currentColor' : 'none'} /></button>}
    <button type="button" className="secondary-button study-card-action" aria-label={editLabel} title={editLabel} aria-haspopup="dialog" disabled={disabled} onClick={onEdit}><Pencil size={17} /></button>
    <button type="button" className="secondary-button study-card-action" aria-label="Study progress" title="Study progress" aria-haspopup="dialog" disabled={disabled} onClick={onProgress}><ChartNoAxesCombined size={17} /></button>
  </div>
}
