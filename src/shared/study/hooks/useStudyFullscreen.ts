import { useState } from 'react'

// Expand within the application, never invoke the browser Fullscreen API.
export function useStudyFullscreen() {
  const [active, setActive] = useState(false)
  return { active, toggle: () => setActive(value => !value), exit: () => setActive(false) }
}
