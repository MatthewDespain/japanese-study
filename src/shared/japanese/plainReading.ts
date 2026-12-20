/** Remove the furigana annotation brackets without changing the reading. */
export function getPlainReading(furigana: string): string {
  return furigana.replace(/[[\]]/g, '')
}
