import type { ReactNode } from 'react'
export default function StudySettingsPanel({ children, storageError }: { children: ReactNode; storageError: boolean }) {
  return <section className="study-settings" aria-label="Study settings">
    <h3>Study settings</h3><div className="study-settings-grid">{children}</div>
    {storageError && <span role="alert">Preferences could not be saved. Changes apply to this session only.</span>}
  </section>
}
