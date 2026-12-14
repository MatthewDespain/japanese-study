import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './app/styles.css'
import App from './app/App.tsx'

// Expose read-only storage diagnostics in development only.
if (import.meta.env.DEV) {
  void import('./features/vocabulary/diagnostics/runVocabularyDiagnostics').then(({ runVocabularyDiagnostics }) => {
    Object.assign(window, { runVocabularyDiagnostics })
  }).catch(error => console.error('Unable to load vocabulary diagnostics:', error))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
