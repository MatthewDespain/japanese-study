import { Upload } from 'lucide-react'

export default function LibraryImportButton({ onClick, disabled, label = 'Import' }: {
  onClick: () => void
  disabled?: boolean
  label?: string
}) {
  return <button type="button" className="secondary-button" disabled={disabled} onClick={onClick}><Upload size={16}/>{label}</button>
}
