import ImportSourceStep from '../../../../shared/import/components/ImportSourceStep'
import type { ComponentProps } from 'react'

const SAMPLE_TEXT = [
  'Japanese\tFurigana\tMeaning\tPart of Speech',
  '地理\t[ちり]\tGeography\tNoun',
  '島\t[しま]\tIsland\tNoun',
  '楽しむ\t[たの]しむ\tTo enjoy\tVerb',
  '美しい\t[うつく]しい\tBeautiful\tAdjective',
  '勉強\t[べんきょう]\tStudy; to study\tNoun, Verb'
].join('\n')

type Props = Pick<ComponentProps<typeof ImportSourceStep>,
  'text' | 'onTextChange' | 'options' | 'onOptionsChange' | 'onLoadingChange'>

export default function VocabularyImportSourceStep(props: Props) {
  return (
    <ImportSourceStep
      {...props}
      title="Vocabulary source"
      description="Paste vocabulary directly or upload a supported file."
      label="Vocabulary data"
      inputId="import-source-text"
      placeholder={'Japanese\tMeaning\n地理\tGeography\n島\tIsland'}
      hint="Japanese and English meaning are required."
      example={{ text: SAMPLE_TEXT, hint: 'Try a sample vocabulary list' }}
      fileMessages={{
        emptyText: 'The selected file contains no vocabulary data.',
        emptyWorksheet: 'The selected worksheet contains no vocabulary data.'
      }}
    />
  )
}
