import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import type { GrammarRepositoryRecords } from '../../storage/grammarRecords'
import { createGrammarRepository } from '../../storage/grammarRepository'
import { seedGrammarFolderFixture } from '../../storage/tests/grammarRepositoryTests'
import { buildGrammarImportBatch,GRAMMAR_IMPORT_EXAMPLE,parseGrammarImport,suggestGrammarMapping,validateGrammarImport,validateGrammarMapping } from '../grammarImport'
import { resolveImportNavigation } from '../../../../shared/import/navigation'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'

export async function runGrammarImportTests(makeRepo:()=>Promise<MultiScopeStudyRepository<GrammarRepositoryRecords>>=async()=>createMemoryRepository<GrammarRepositoryRecords>()){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rejects=async(f:()=>unknown)=>{try{await f();return false}catch{return true}}
  const preview=(text:string,existing:readonly {grammar:string}[]=[])=>{
    const doc=parseGrammarImport(text)
    return validateGrammarImport(doc,suggestGrammarMapping(doc),existing)
  }
  const doc=parseGrammarImport(GRAMMAR_IMPORT_EXAMPLE),mapping=suggestGrammarMapping(doc)
  const sample=validateGrammarImport(doc,mapping,[])
  check('Sample detects TSV header and two rows',doc.hasHeader&&doc.delimiter==='\t'&&doc.rows.length===2)
  check('All columns map',eq(Object.values(mapping),[0,1,2,3,4,5]))
  check('Two valid sample entries',sample.summary.valid===2)
  check('Multiple formation categories',eq(sample.rows[1].input.formations.map(f=>f.category),['i-adjective','na-adjective','exceptions']))
  check('Multiple translated examples',sample.rows[1].input.examples.length===2&&sample.rows[1].input.examples[1].english==='It looks like rain.')
  check('Furigana kept',sample.rows[0].input.examples[0].japanese.includes('音楽[おん][がく]'))
  check('Markdown and line break kept',sample.rows[1].input.explanation==='**Appearance**, not hearsay.\n- Based on what you observe.')
  check('Legacy answer column is ignored',!preview('Grammar\tMeaning\tFormation\tJapanese Answer\n〜なら\tIf\trule\t別').rows[0].input.japaneseAnswer)
  const plain=preview('〜なら\tIf\tPlain form + なら')
  check('Headerless positional mapping',plain.summary.valid===1&&plain.rows[0].input.grammar==='〜なら')
  check('Unlabelled rule becomes General',plain.rows[0].input.formations[0].customCategory==='General')
  const csv=preview('Meaning,Formation,Grammar,JLPT,Examples\n"Even, if","Custom (Condition): Clause + ても",〜ても,n4,雨でも行く。')
  check('Reordered CSV mapping and quoted commas',csv.summary.valid===1&&csv.rows[0].input.meaning==='Even, if')
  check('Custom category preserved',csv.rows[0].input.formations[0].customCategory==='Condition')
  check('JLPT normalized',csv.rows[0].input.jlpt==='N4')
  check('Example translation optional',csv.rows[0].input.examples[0].english===undefined)
  const header='Grammar\tMeaning\tFormation\tJLPT\tExamples\n'
  const mixed=preview(header+'間[あいだ]に\tDuring\tPhrase: rule\tN4\n間に\tDuring\tPhrase: rule\tN4\n〜ば\t\tVerb: rule\tN3\n〜ば\tIf\tVerb: rule\tN3\n〜なら\tIf\t\tN3\n〜ても\tEven if\tVerb: rule\tN6\n〜から\tBecause\tVerb:\tN5\n〜ので\tBecause\tCustom (): rule\tN4\n〜のに\tAlthough\trule\tN3\t| English\n〜と\tIf\trule\tN4\tExample\textra')
  check('Furigana-insensitive duplicate',mixed.rows[1].status==='duplicate')
  check('Invalid earlier row does not reserve name',mixed.rows[2].status==='invalid'&&mixed.rows[3].status==='valid')
  check('Blank optional formation accepted',mixed.rows[4].status==='valid'&&mixed.rows[4].input.formations.length===0)
  check('Two-column header import works',preview('Grammar\tMeaning\n〜なら\tIf').summary.valid===1)
  check('Headerless two-column import works',preview('〜なら\tIf').summary.valid===1)
  check('Invalid level rejected',mixed.rows[5].status==='invalid')
  check('Empty labelled rule rejected',mixed.rows[6].status==='invalid')
  check('Empty custom label rejected',mixed.rows[7].status==='invalid')
  check('Missing Japanese example rejected',mixed.rows[8].status==='invalid')
  check('Extra unmapped cells beyond header rejected',mixed.rows[9].status==='invalid')
  check('Accurate summary',eq(mixed.summary,{total:10,valid:3,duplicate:1,invalid:6,warningRows:0}))
  check('Existing names win',preview('間に\tDuring\trule',[{grammar:'間[あいだ]に'}]).summary.duplicate===1)
  check('Duplicate mapping rejected',validateGrammarMapping({...mapping,meaning:0},doc.columnCount).length>0)
  check('Missing optional mapping accepted',validateGrammarMapping({...mapping,formation:null},doc.columnCount).length===0)
  const nav=resolveImportNavigation({currentStep:0,targetStep:3,text:'Grammar\tMeaning\tFormation\n〜ば\t\t',options:{},document:null,mapping,parse:parseGrammarImport,suggestMapping:suggestGrammarMapping,validateMapping:validateGrammarMapping,hasValidRows:(d,m)=>validateGrammarImport(d,m,[]).summary.valid>0})
  check('Cannot skip preview with no valid rows',nav.step===2&&!!nav.error)
  const repo=await makeRepo(),service=createGrammarRepository(repo)
  await seedGrammarFolderFixture(repo)
  const empty=await service.read(),lesson=empty.nodes.find(n=>n.type==='lesson')!.id
  const foreignScope={collectionId:'local-user',feature:'vocabulary'}
  await repo.commit({scope:foreignScope,operationId:'vocab-seed',expectedRevision:null,mutations:[{store:'entries',kind:'insert',record:{...sample.rows[0].input,id:'foreign',position:0,createdAt:1,updatedAt:1}}]})
  const foreignBefore=await repo.read(foreignScope,'entries',{kind:'keys',ids:['foreign']})
  let id=0
  const batch=buildGrammarImportBatch(mixed,[lesson,'shared-custom'],()=> 'import-'+(++id))
  check('Only valid rows selected in source order',batch.length===3&&batch[0].input.grammar==='間[あいだ]に'&&batch[1].input.grammar==='〜ば'&&batch[2].input.grammar==='〜なら')
  check('Folder assignment copied per entry',eq(batch[0].folderIds,[lesson,'shared-custom'])&&batch[0].folderIds!==batch[1].folderIds)
  check('Preview and plan construction do not write',(await service.read()).grammarRevision===null)
  check('Invalid folder rejects entire batch',await rejects(()=>service.prepareCreate('bad-folder',empty,[batch[0],{...batch[1],folderIds:['missing']}],10)))
  check('Failed batch leaves scope untouched',(await service.read()).grammarRevision===null)
  const plan=await service.prepareCreate('import',empty,batch,10)
  const stale=await service.prepareCreate('stale',empty,buildGrammarImportBatch(sample,[],()=> 'stale-'+(++id)),10)
  check('Plan is read-only until commit',(await service.read()).entries.length===0)
  await service.commit(plan)
  const saved=await service.read()
  check('Exactly three entries and six cards saved',saved.entries.length===3&&saved.cards.length===6)
  check('Each entry has independent recall directions',saved.entries.every(e=>eq(saved.cards.filter(c=>c.entryId===e.id).map(c=>c.direction),['english-recall','japanese-recall'])))
  check('New scheduling state',saved.cards.every(c=>c.dueAt===10&&c.scheduling.stage==='new'))
  check('Both memberships per entry',saved.memberships.length===6&&saved.entries.every(e=>eq(saved.effectiveFolderIds.get(e.id),[lesson,'shared-custom'])))
  check('Reimport finds only duplicates and invalid rows',validateGrammarImport(parseGrammarImport(header+'間に\tDuring\trule\tN4\n〜ば\tIf\trule\tN3'),{grammar:0,meaning:1,formation:2,jlpt:3,examples:4,explanation:null},saved.entries).summary.duplicate===2)
  check('Exact commit replay safe',(await service.commit(plan)).replayed)
  check('Stale plan fails atomically',await rejects(()=>service.commit(stale))&&(await service.read()).entries.length===3)
  check('Vocabulary scope unchanged',eq(await repo.read(foreignScope,'entries',{kind:'keys',ids:['foreign']}),foreignBefore))
  check('Shared folder revision unchanged',saved.folderRevision===empty.folderRevision)
  const next=buildGrammarImportBatch(sample,[],()=> 'next-'+(++id))
  await service.commit(await service.prepareCreate('second',saved,next,20))
  const after=await service.read()
  check('Unassigned imported entries use Custom Content',next.every(e=>eq(after.effectiveFolderIds.get(e.id),[CUSTOM_CONTENT_FOLDER_ID])))
  check('Existing entries and cards retained',eq(after.entries.slice(0,3),saved.entries)&&eq(after.cards.slice(0,6),saved.cards))
  return {passed,failed}
}
