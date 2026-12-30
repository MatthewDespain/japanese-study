import type { VocabularyWord } from '../../types/vocab'
import VocabularyStudyDetails from '../components/VocabularyStudyDetails'

/** All vocabulary entries have a Notes panel, including legacy or empty Notes.
 * StudyWindow determines whether the current answer has been revealed. */
export function vocabularyAnswerDetails(word:VocabularyWord|undefined,key:string,rowHeight?:number){
  return word?{key,label:'Vocabulary details',content:<VocabularyStudyDetails word={word} rowHeight={rowHeight}/>} : undefined
}
