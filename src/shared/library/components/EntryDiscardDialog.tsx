import ModalDialog from '../../components/ModalDialog'
import { DISCARD_ESCAPE_DELAY_MS } from '../../components/discardEscape'

export default function EntryDiscardDialog({ editing, onKeepEditing, onDiscard }: {
  editing: boolean; onKeepEditing: () => void; onDiscard: () => void
}) {
  return <ModalDialog role="alertdialog" escapeDelayMs={DISCARD_ESCAPE_DELAY_MS} onEscape={onDiscard}
    title={editing ? 'Discard these changes?' : 'Discard this entry?'} onClose={onKeepEditing}
    actions={<>
      <button type="button" className="secondary-button" onClick={onKeepEditing}>Keep editing</button>
      <button type="button" className="primary-button app-modal-discard" onClick={onDiscard}>{editing ? 'Discard changes' : 'Discard entry'}</button>
    </>}>
    <p>{editing ? 'Your unsaved changes will be lost. The existing entry will remain unchanged.' : 'The information you entered will be lost. This new entry will not be saved.'} Press Escape again to discard, or choose Keep editing.</p>
  </ModalDialog>
}
