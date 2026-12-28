import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Flag, Pause, Play, RotateCcw } from 'lucide-react'
import ModalDialog from '../../components/ModalDialog'

export interface ProgressCard {
  id: string
  label: string
  interval: string
  flagged: boolean
  suspended: boolean
}
export interface CardManagementActions {
  onFlag: (id: string, flagged: boolean) => boolean | Promise<boolean>
  onSuspend: (id: string, suspended: boolean) => boolean | Promise<boolean>
  onReset: (id: string) => boolean | Promise<boolean>
}

export type StudyProgressManagement = Pick<CardManagementActions,'onFlag'|'onSuspend'> & Partial<Pick<CardManagementActions,'onReset'>>
export default function StudyProgressDialog({ entry, dateAdded, cards, onClose, onFlag, onSuspend, onReset, disabled = false }: Partial<StudyProgressManagement> & { entry: ReactNode; dateAdded: string; cards: readonly ProgressCard[]; onClose: () => void; disabled?: boolean }) {
  const [resetId, setResetId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const inFlight=useRef(false)
  const [saving,setSaving]=useState(false)
  const locked=disabled||saving
  const management = onFlag && onSuspend ? { onFlag, onSuspend, onReset } : null
  const resetting = management?.onReset && cards.find(card => card.id === resetId)
  async function apply(action: () => boolean | Promise<boolean>) {
    if(inFlight.current||disabled)return false
    inFlight.current=true;setSaving(true)
    try {
      const saved = await action()
      setError(saved ? '' : 'Unable to save this change. Check storage and try again.')
      return saved
    } catch(error) { setError(error instanceof Error ? error.message : String(error)); return false }
    finally {inFlight.current=false;setSaving(false)}
  }
  return <><ModalDialog title="Study progress" onClose={onClose} actions={<button type="button" className="primary-button" onClick={onClose}>Close</button>}>
    <div className="study-progress-entry">{entry}<small>Date added: {dateAdded}</small></div>
    {error && <p className="error-notice" role="alert">{error}</p>}
    {cards.length === 0 && <p>No flashcards available for this entry.</p>}
    <div className="study-progress-cards" aria-busy={saving}>{cards.map(card => <section key={card.id} className="study-progress-detail">
      <div className="study-progress-detail-heading"><h3>{card.label}</h3>{card.suspended && <span>Suspended</span>}{management ? <button type="button" className={`secondary-button study-card-action${card.flagged ? ' study-card-flagged' : ''}`} aria-label={`${card.flagged ? 'Unflag' : 'Flag'} ${card.label}`} aria-pressed={card.flagged} disabled={locked} onClick={() => apply(() => management.onFlag(card.id, !card.flagged))}><Flag size={16} fill={card.flagged ? 'currentColor' : 'none'} /></button> : card.flagged && <span>Flagged</span>}</div>
      <small>Current interval</small><strong className="study-progress-interval">{card.interval}</strong>
      {management && <div className="study-progress-detail-actions"><button type="button" className="secondary-button" disabled={locked} onClick={() => apply(() => management.onSuspend(card.id, !card.suspended))}>{card.suspended ? <Play size={15} /> : <Pause size={15} />}{card.suspended ? 'Resume' : 'Suspend'}</button>{management.onReset && <button type="button" className="secondary-button" disabled={locked} onClick={() => { setError(''); setResetId(card.id) }}><RotateCcw size={15} /> Reset progress</button>}</div>}
    </section>)}</div>
  </ModalDialog>
    {management && resetting && <ModalDialog title="Reset scheduling progress?" role="alertdialog" onClose={() => setResetId(null)} actions={<><button type="button" className="secondary-button" autoFocus onClick={() => setResetId(null)}>Cancel</button><button type="button" className="primary-button" disabled={locked} onClick={async () => { if (await apply(() => management.onReset!(resetting.id))) setResetId(null) }}>Reset progress</button></>}><p>Reset learning progress for this card, and the scheduling algorithm will start from the beginning. Historical reviews, flags, and suspension status will be preserved.</p>{error && <p className="error-notice" role="alert">{error}</p>}</ModalDialog>}
  </>
}
