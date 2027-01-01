/** Shared reference-data credits; no dependency on any reference provider or assets. */
export interface DataSource {
  readonly id: string
  readonly name: string
  readonly copyright: string
  readonly url: string
  readonly license: string
  readonly licenseUrl: string
  readonly adaptation: string
  readonly attributionUrl?: string
  readonly datasetNotesUrl?: string
}

export const KANJI_DATA_SOURCES: readonly DataSource[] = [
  {
    id: 'kanjidic2',
    name: 'KANJIDIC2',
    copyright: 'James William Breen and the Electronic Dictionary Research and Development Group (EDRDG)',
    url: 'https://www.edrdg.org/wiki/KANJIDIC_Project.html',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionUrl: 'https://www.edrdg.org/edrdg/licence.html',
    datasetNotesUrl: '/kanji-reference/ATTRIBUTION.md',
    adaptation: 'Adapted metadata: kanji characters, school grades, stroke counts, classical radical numbers and frequency rankings are extracted into local JSON.'
  },
  {
    id: 'kanjivg',
    name: 'KanjiVG',
    copyright: 'Ulrich Apel and contributors',
    url: 'https://kanjivg.tagaini.net/',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    attributionUrl: 'https://kanjivg.tagaini.net/kanjivg/',
    datasetNotesUrl: '/kanji-reference/ATTRIBUTION.md',
    adaptation: 'Adapted stroke order and component data: SVGs are converted to ordered paths, stroke numbers and hierarchical component mappings. Presentation normalizes split components and applies local label corrections.'
  }
]

/** Extend this list when additional modules incorporate external datasets. */
export const DATA_SOURCES: readonly DataSource[] = [...KANJI_DATA_SOURCES]
