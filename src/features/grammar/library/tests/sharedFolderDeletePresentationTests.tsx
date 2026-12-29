import { renderToStaticMarkup } from 'react-dom/server'
import GrammarFolderDeleteDialog from '../components/GrammarFolderDeleteDialog'
import { SharedFolderDeleteDetails } from '../../../../shared/folders/components/SharedFolderDeleteDialog'
import type { FolderDeletionPreview } from '../../storage/grammarFolderManagement'

export function runSharedFolderDeletePresentationTests() {
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  const names=['Custom Content / Test','Custom Content / Other']
  const preview:FolderDeletionPreview={folderIds:['a','b','c'],affectedEntries:{vocabulary:12,grammar:5,kanji:0},request:{collectionId:'test',operationId:'preview',participants:[]}}
  const initial=renderToStaticMarkup(<GrammarFolderDeleteDialog names={names} prepare={async()=>preview} commit={async()=>{}} onClose={()=>{}} blocked={false}/>)
  check('Single dialog automatically loads impact with disabled permanent action',!initial.includes('Review impact')&&initial.includes('Delete permanently')&&initial.includes('class="bulk-delete-confirm" disabled=""')&&initial.includes('Calculating deletion impact'))
  check('Chosen folders and preservation message are shown',names.every(n=>initial.includes(n))&&initial.includes('Entries, flashcards and review history will not be deleted'))
  const reviewed=renderToStaticMarkup(<SharedFolderDeleteDetails names={names} preview={preview}/>)
  check('Preview shows total including subfolders',reviewed.includes('<strong>3</strong>')&&reviewed.includes('including subfolders'))
  check('All module-specific counts include zero',reviewed.includes('<strong>12</strong><span>Vocabulary')&&reviewed.includes('<strong>5</strong><span>Grammar')&&reviewed.includes('<strong>0</strong><span>Kanji'))
  check('Loading keeps the impact grid and all count placeholders mounted',initial.includes('Deletion impact')&&initial.includes('shared-folder-delete-stats')&&(initial.match(/<strong>—<\/strong>/g)||[]).length===4)
  check('Ready retains reserved status line',reviewed.includes('visibility:hidden')&&reviewed.includes('shared-folder-delete-hint'))
  return {passed,failed}
}
