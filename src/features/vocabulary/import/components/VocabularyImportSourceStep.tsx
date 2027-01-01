import ImportSourceStep from '../../../../shared/import/components/ImportSourceStep'
import type { ComponentProps } from 'react'

const SAMPLE_TEXT = [
  'Japanese\tMeaning\tPart of Speech\tNotes',
  '地[ち]理[り]\tGeography\tNoun\t**Subject**: geography',
  '島[しま]\tIsland\tNoun\t',
  '楽[たの]しむ\tTo enjoy\tう-Verb\t',
  '美[うつく]しい\tBeautiful\tい-Adjective\t',
  '食[た]べる\tTo eat\tる-Verb\t'
].join('\n')

type Props = Pick<ComponentProps<typeof ImportSourceStep>,
  'sourceSelection' | 'text' | 'onTextChange' | 'options' | 'onOptionsChange' | 'onLoadingChange'>

export default function VocabularyImportSourceStep(props: Props) {
  return (
    <ImportSourceStep
      {...props}
      title="Vocabulary source"
      description="Paste vocabulary directly or upload a supported file."
      label="Vocabulary data"
      inputId="import-source-text"
      placeholder={'Japanese\tMeaning\n地[ち]理[り]\tGeography\n島[しま]\tIsland'}
      hint="Japanese and English meaning are required."
      example={{ text: SAMPLE_TEXT, hint: 'Try a sample vocabulary list' }}
      fileMessages={{
        emptyText: 'The selected file contains no vocabulary data.',
        emptyWorksheet: 'The selected worksheet contains no vocabulary data.'
      }}
    />
  )
}
