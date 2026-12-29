import { createLocalKanjiReferenceProvider } from './kanjiReferenceProvider'

// One provider per application lifetime: grade sorting and expanded details
// share the same pinned catalog, single-flight requests and bounded caches.
// Construction is inert; no requests until a consumer calls a lookup.
export const localKanjiReference = createLocalKanjiReferenceProvider()
