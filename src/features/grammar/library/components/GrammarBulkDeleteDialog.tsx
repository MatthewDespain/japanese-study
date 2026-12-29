import { useMemo } from 'react'
import PreparedEntryDeleteDialog from '../../../../shared/library/components/PreparedEntryDeleteDialog'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import { getInlineFuriganaPlainText } from '../../../../shared/japanese/inlineFurigana'
import type { GrammarSnapshot, useGrammarLibrary } from '../hooks/useGrammarLibrary'

type Controller=ReturnType<typeof useGrammarLibrary>
interface Props {
  snapshot:GrammarSnapshot
  selectedIds:readonly string[]
  hidden:number
  stale:boolean
  blocked:boolean
  preview:Controller['previewEntryDeletion']
  commit:Controller['commitEntryDeletion']
  onClose:()=>void
  onDeleted:()=>void
}
export default function GrammarBulkDeleteDialog({snapshot,selectedIds,hidden,stale,blocked,preview,commit,onClose,onDeleted}:Props) {
  const items=useMemo(()=>{
    const ids=new Set(selectedIds)
    return snapshot.entries.filter(e=>ids.has(e.id)).sort((a,b)=>getInlineFuriganaPlainText(a.grammar).localeCompare(getInlineFuriganaPlainText(b.grammar),'ja')||a.meaning.localeCompare(b.meaning))
      .map(e=>({id:e.id,primary:<InlineFuriganaText text={e.grammar}/>,secondary:<InlineFuriganaText text={e.meaning}/>}))
  },[snapshot,selectedIds])
  return <PreparedEntryDeleteDialog feature="grammar" countLabel="Grammar entries" items={items} hidden={hidden} stale={stale} blocked={blocked}
    preview={()=>preview(snapshot,selectedIds)} commit={commit} onClose={onClose} onDeleted={onDeleted}/>
}
