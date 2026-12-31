import { renderToStaticMarkup } from 'react-dom/server'
import { buildKanjiQuestion, kanjiQuestionContentKey } from '../adapters/kanjiMultipleChoice'
import KanjiStudyFace, { KanjiStudyCharacter } from '../components/KanjiStudyFace'
import { createStudyRandom } from '../../../../shared/study/engine/multipleChoice'
import { meaningChoiceKeys } from '../../../../shared/study/engine/meaningChoiceKeys'
import { rememberQuestion, answerRememberedQuestion, quizHistoryScore, incorrectQuizIds, unansweredStudyCount } from '../../../../shared/study/engine/quizHistory'
import MultipleChoiceCard from '../../../../shared/study/components/MultipleChoiceCard'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import type { KanjiEntry } from '../../types/kanji'

export function runKanjiMultipleChoiceTests() {
  let passed=0,failed=0
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error('FAIL: '+name)}}
  const make=(id:string,character:string,meaning:string):KanjiEntry=>({id,character,meaning,onyomi:[],kunyomi:[],createdAt:1,updatedAt:1})
  const target={...make('a','父','Father; dad'),onyomi:['フ'],kunyomi:['ちち','とう']}
  const overlapping=make('b','親','Dad / parent')
  const tree=make('c','木','Tree')
  const water=make('d','水','Water')
  const fire=make('e','火','Fire')
  const mountain=make('f','山','Mountain')
  const duplicateMeaning=make('g','林',' tree ')
  const entries=[target,overlapping,tree,water,fire,mountain,duplicateMeaning]
  const selected=new Set([target.id,overlapping.id,tree.id,water.id,fire.id])
  const build=(direction:'english-recall'|'japanese-recall',pool=entries,ids=selected)=>buildKanjiQuestion(target,direction,pool,ids,createStudyRandom('test'))
  const en=build('english-recall')!
  const jp=build('japanese-recall')!
  check('Four choices in each recall direction',en.choices.length===4&&jp.choices.length===4)
  check('English labels use authored meaning',en.choices.find(c=>c.id==='a')?.label==='Father; dad')
  check('Japanese labels use exact kanji',jp.choices.find(c=>c.id==='a')?.label==='父')
  check('All selected-folder choices preferred when possible',[en,jp].every(q=>q.choices.every(c=>selected.has(c.id))))
  check('Exclude overlapping correct meaning in both directions',[en,jp].every(q=>!q.choices.some(c=>c.id==='b')))
  check('Only one correct choice',[en,jp].every(q=>q.correctId==='a'&&q.choices.filter(c=>c.id==='a').length===1))
  const narrow=build('english-recall',entries,new Set(['a','c']))!
  check('Fallback uses outside-folder choices while retaining available preferred distractor',narrow.choices.some(c=>c.id==='c')&&narrow.choices.filter(c=>!['a','c'].includes(c.id)).length===2)
  check('Too small collection uses flashcard fallback',build('japanese-recall',[target,tree,water])===null)
  check('Ambiguous alternatives cannot manufacture a fourth option',build('english-recall',[target,overlapping,tree,water,duplicateMeaning])===null)
  check('English alternatives normalize whitespace, case, and fullwidth delimiters',meaningChoiceKeys('Father ／ DAD').includes('dad'))
  check('Parenthetical qualifiers are not split',meaningChoiceKeys('tree (wood, lumber); plant').includes('tree (wood, lumber)')&&!meaningChoiceKeys('tree (wood, lumber); plant').includes('lumber)'))
  const compat=make('h','神','Deity')
  const standard=make('i','神','God')
  const exact=buildKanjiQuestion(compat,'japanese-recall',[compat,standard,tree,water],new Set(),createStudyRandom('exact'))
  check('Distinct compatibility characters retain exact identity',exact?.choices.some(c=>c.label==='神')===true&&exact.choices.some(c=>c.label==='神'))
  check('Identical random seed produces stable order',JSON.stringify(build('english-recall'))===JSON.stringify(en))
  check('Content key independent of collection ordering',kanjiQuestionContentKey(entries)===kanjiQuestionContentKey([...entries].reverse()))
  const edited={...target,notes:'new note',onyomi:['フ','ホ'],jlpt:'N1' as const}
  check('Notes, readings and JLPT edits preserve history key',kanjiQuestionContentKey([target])===kanjiQuestionContentKey([edited]))
  check('Meaning edit invalidates history key',kanjiQuestionContentKey([target])!==kanjiQuestionContentKey([{...target,meaning:'Parent'}]))
  check('Character edit invalidates history key',kanjiQuestionContentKey([target])!==kanjiQuestionContentKey([{...target,character:'母'}]))
  let history=rememberQuestion(new Map(),'a:mcq',()=>jp)
  history=answerRememberedQuestion(history,'a:mcq','c')
  const revisited=rememberQuestion(history,'a:mcq',()=>en)
  check('Previous retains exact options and selected answer',revisited===history&&revisited.get('a:mcq')?.question===jp&&revisited.get('a:mcq')?.selected==='c')
  check('Cannot change submitted answer',answerRememberedQuestion(history,'a:mcq','a')===history)
  check('Score tracks answered and incorrect only',quizHistoryScore(history,['a:mcq']).attempted===1&&quizHistoryScore(history,['a:mcq']).correct===0)
  check('Retry includes incorrect cards only',incorrectQuizIds(history,['a','b'],id=>id+':mcq').join(',')==='a')
  check('Skipped or fallback questions remain unanswered',unansweredStudyCount(['a','b','c'],1)===2)
  const noHint=renderToStaticMarkup(<KanjiStudyCharacter entry={target} showReading={false}/>)
  const hint=renderToStaticMarkup(<KanjiStudyCharacter entry={target} showReading/>)
  check('Choice kanji hides readings by default',noHint.includes('父')&&!noHint.includes('フ')&&!noHint.includes('ちち'))
  check('Choice hint reuses left and right reading groups',hint.indexOf('フ')<hint.indexOf('父')&&hint.indexOf('父')<hint.indexOf('ちち'))
  const empty=renderToStaticMarkup(<KanjiStudyCharacter entry={tree} showReading showEmptyReadings/>)
  check('Revealed bare MCQ option keeps both labels and two em dashes',empty.includes('On&#x27;yomi')&&empty.includes('Kun&#x27;yomi')&&(empty.match(/>—<\/span>/g)?.length===2))
  const partial=renderToStaticMarkup(<KanjiStudyCharacter entry={{...target,kunyomi:[]}} showReading showEmptyReadings/>)
  check('Revealed partial MCQ option retains actual reading and one em dash',partial.includes('フ')&&partial.includes('Kun&#x27;yomi')&&(partial.match(/>—<\/span>/g)?.length===1))
  const concealed=renderToStaticMarkup(<KanjiStudyCharacter entry={tree} showReading={false} showEmptyReadings/>)
  check('Concealed MCQ option does not expose missing reading labels',!concealed.includes('kanji-study-reading-group'))
  const emptyPrompt=renderToStaticMarkup(<KanjiStudyFace entry={tree} direction="english-recall" showReading showEmptyReadings location=""/>)
  check('Revealed English MCQ prompt preserves missing reading labels',emptyPrompt.includes('On&#x27;yomi')&&emptyPrompt.includes('Kun&#x27;yomi')&&emptyPrompt.includes('木'))
  const emptyHint=renderToStaticMarkup(<KanjiStudyFace entry={tree} direction="japanese-recall" showReading showEmptyReadings location=""/>)
  check('MCQ reading-only hint uses placeholders without exposing target',emptyHint.includes('On&#x27;yomi')&&emptyHint.includes('Kun&#x27;yomi')&&!emptyHint.includes('木')&&emptyHint.includes('kanji-study-meaning-row')&&emptyHint.indexOf('kanji-study-onyomi')<emptyHint.indexOf('Tree')&&emptyHint.indexOf('Tree')<emptyHint.indexOf('kanji-study-kunyomi'))

  const markup=renderToStaticMarkup(<MultipleChoiceCard question={jp} prompt="Father" selected="c" onSelect={()=>{}} answerLanguage="ja" answerFooter={<span>Kanji details</span>}/>)
  check('Shared UI highlights wrong and correct answers',markup.includes('study-mcq-correct')&&markup.includes('study-mcq-incorrect')&&markup.includes('Correct answer'))
  check('Answer details are available after submission',markup.includes('Kanji details'))
  check('Detail footer hidden before submission',!renderToStaticMarkup(<MultipleChoiceCard question={jp} prompt="Father" selected={null} onSelect={()=>{}} answerFooter={<span>Kanji details</span>}/>).includes('Kanji details'))
  const completion=renderToStaticMarkup(<StudyCompletion format="mcq" terms={1} cardsStudied={3} correct={0} incorrect={1} unanswered={2} onBack={()=>{}} onRestart={()=>{}} onSwitch={()=>{}} onRetry={()=>{}}/>)
  check('Shared completion offers retry, unanswered and format switch',['Retry','Unanswered','Restart with flashcards','Go back'].every(text=>completion.includes(text)))
  return {passed,failed}
}
