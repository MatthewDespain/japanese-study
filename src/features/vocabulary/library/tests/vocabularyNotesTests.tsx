import { renderToStaticMarkup } from 'react-dom/server'
import VocabForm from '../components/VocabForm'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import type { VocabularyWord } from '../../types/vocab'
export function runVocabularyNotesTests(){
  let passed=0,failed=0
  const word:VocabularyWord={id:'v',japanese:'地理',furigana:'[ち][り]',meaning:'Geography',notes:'**Usage**',partOfSpeech:'Noun',course:'',lesson:'',createdAt:1,updatedAt:2}
  const form=(entry?:VocabularyWord)=>renderToStaticMarkup(<VocabForm word={entry} words={[word]} nodes={createBuiltInFolders()} initialAssignment={{academicFolderId:null,customFolderIds:[]}} onSave={()=>null} onClose={()=>{}}/>)
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const edit=form(word),add=form()
  check('Add and Edit render Notes between meaning and part of speech',[edit,add].every(html=>html.indexOf('>Notes</h3>')>html.indexOf('English meaning *')&&html.indexOf('>Notes</h3>')<html.indexOf('Part of speech',html.indexOf('English meaning *'))))
  check('Existing notes populate editor and new word starts empty',edit.includes('**Usage**')&&!add.includes('**Usage**'))
  return {passed,failed}
}
