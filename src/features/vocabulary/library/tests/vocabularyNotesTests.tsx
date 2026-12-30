import { renderToStaticMarkup } from 'react-dom/server'
import { vocabularyAnswerDetails } from '../../study/adapters/vocabularyAnswerDetails'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import VocabularyStudyDetails from '../../study/components/VocabularyStudyDetails'
import VocabularyReviewCard from '../../study/components/VocabularyReviewCard'
import { createCard } from '../../flashcards/spacedRepetition'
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
  check('Add vocab uses inline example and no separate Furigana textbox',add.includes('placeholder="楽[たの]しむ"')&&add.includes('Add vocab')&&!add.includes('placeholder="[たの]しむ"'))
  check('Edit displays inline spelling and existing per-kanji preview',edit.includes('value="地[ち]理[り]"')&&edit.includes('<rt>ち</rt>')&&edit.includes('<rt>り</rt>'))
  const details=renderToStaticMarkup(<VocabularyStudyDetails word={word} rowHeight={20}/>)
  check('Study Notes reuse formatted library content and saved row density',details.includes('<h3>Notes</h3>')&&details.includes('<strong>')&&details.includes('Usage')&&details.includes('--library-detail-font-scale:0.6'))
  const card=createCard(word.id,'japanese-recall')
  const review=(revealed:boolean,entry=word)=>renderToStaticMarkup(<VocabularyReviewCard card={card} word={entry} revealed={revealed} showReading={false} location="" onToggle={()=>{}}/>)
  check('Review hides Notes disclosure on the question side',!review(false).includes('Vocabulary details'))
  check('Review adds collapsed disclosure after revealing',review(true).includes('Vocabulary details')&&review(true).includes('aria-expanded="false"')&&!review(true).includes('Usage'))
  check('All revealed Review cards expose details, including legacy and empty Notes', [undefined, '', '  '].every(notes=>review(true,{...word,notes}).includes('Vocabulary details')))
  check('Empty study Notes show the same em-dash as library Notes', renderToStaticMarkup(<VocabularyStudyDetails word={{...word,notes:undefined}}/>).includes('>—</p>'))
  function PracticeFixture({entry,revealed}:{entry:VocabularyWord;revealed:boolean}){
    const controller=useStudySession(['v'])
    return <StudyWindow controller={{...controller,session:{...controller.session,revealed}}} content={{prompt:'Question',answer:'Answer',questionLabel:'Recall'}} emptyMessage="Empty" answerDetails={vocabularyAnswerDetails(entry,'v',70)}/>
  }
  const practice=(entry:VocabularyWord,revealed:boolean)=>renderToStaticMarkup(<PracticeFixture entry={entry} revealed={revealed}/>)
  check('Revealed Practice exposes details regardless of Notes content',[undefined,'','  ','**Usage**'].every(notes=>practice({...word,notes},true).includes('Vocabulary details')))
  check('Practice details remain hidden before answer, including notes',!practice(word,false).includes('Vocabulary details'))
  check('Missing entry never exposes a stale details panel',vocabularyAnswerDetails(undefined,'v')===undefined)
  return {passed,failed}
}
