
import { lazy, Suspense, useEffect } from 'react'
import { installEscapeFocusCleanup } from '../shared/navigation/escapeFocus'
import { BrowserRouter, Routes, Route } from 'react-router-dom'

import Sidebar from '../layouts/Sidebar'

import Dashboard from '../features/dashboard/Dashboard'
import Vocab from '../features/vocabulary/Vocab'
import Kanji from '../features/kanji/Kanji'
import Statistics from '../features/statistics/Statistics'
import Settings from '../features/settings/Settings'

const Grammar = lazy(() => import('../features/grammar/Grammar'))


function App() {
  useEffect(installEscapeFocusCleanup, [])
  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar />

        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/vocab" element={<Vocab />} />
            <Route path="/grammar" element={<Suspense fallback={<div className="page" role="status">Loading Grammar…</div>}><Grammar /></Suspense>} />
            <Route path="/kanji" element={<Kanji />} />
            <Route path="/statistics" element={<Statistics />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App
