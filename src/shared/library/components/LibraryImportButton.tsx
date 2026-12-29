import { Upload } from 'lucide-react'

export default function LibraryImportButton({ onClick, disabled, title, label = 'Import' }: {
  onClick: () => void
  disabled?: boolean
  label?: string
  title?: string
}) {
  return <button type="button" className="secondary-button" disabled={disabled} title={title} onClick={onClick}><Upload size={16}/>{label}</button>
}
