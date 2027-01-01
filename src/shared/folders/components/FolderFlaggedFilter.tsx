import { folderPanePreferences, useFlaggedOnly } from '../folderPanePreferences'

export default function FolderFlaggedFilter({ onChange }: { onChange?: () => void }) {
  const flaggedOnly = useFlaggedOnly()
  return <div className="folder-flagged-section">
    <label className="folder-flagged-filter"><input type="checkbox" checked={flaggedOnly} onChange={event => {
      folderPanePreferences.setFlaggedOnly(event.target.checked)
      onChange?.()
    }} /> Flagged only</label>
  </div>
}
