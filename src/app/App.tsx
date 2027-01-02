
import { lazy, Suspense, useEffect } from 'react'
import { installEscapeFocusCleanup } from '../shared/navigation/escapeFocus'
import { BrowserRouter, Routes, Route } from 'react-router-dom'

import LocalProfileProvider from '../shared/profile/context/LocalProfileProvider'
import Sidebar from '../layouts/Sidebar'
import PreferenceBootstrap from './PreferenceBootstrap'

// Each route loads its own feature code on demand. Keep the application shell
// mounted while the selected page's first chunk is loading.
const Dashboard = lazy(() => import('../features/dashboard/Dashboard'))
const Vocab = lazy(() => import('../features/vocabulary/Vocab'))
const Grammar = lazy(() => import('../features/grammar/Grammar'))
const Kanji = lazy(() => import('./KanjiRoute'))
const Statistics = lazy(() => import('../features/statistics/Statistics'))
const Settings = lazy(() => import('../features/settings/Settings'))

function App() {
  useEffect(installEscapeFocusCleanup, [])
  return (
    <LocalProfileProvider>
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar />

        <main className="main-content">
          <PreferenceBootstrap>
          <Suspense fallback={<div className="page" role="status">Loading page…</div>}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/vocab" element={<Vocab />} />
              <Route path="/grammar" element={<Grammar />} />
              <Route path="/kanji" element={<Kanji />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </Suspense>
          </PreferenceBootstrap>
        </main>
      </div>
    </BrowserRouter>
    </LocalProfileProvider>
  )
}

export default App
