/** Standard library dropdown options shared by Vocabulary, Grammar and future modules. */
export function standardLibrarySortOptions<Japanese extends string>(japanese: Japanese) {
  return [
    { value: japanese, label: 'Alphabetical (Japanese)' },
    { value: 'meaning', label: 'Alphabetical (English)' },
    { value: 'createdAt', label: 'Date added' },
    { value: 'nextReview', label: 'Next review' },
    { value: 'interval', label: 'Current interval' },
    { value: 'folders', label: 'Folders' }
  ] as const
}
