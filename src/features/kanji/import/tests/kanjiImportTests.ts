import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository,ReviewHistoryRecord } from '../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { createSharedFolderRepository } from '../../../../shared/folders/repository/sharedFolderRepository'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { resolveImportNavigation } from '../../../../shared/import/navigation'
import { MAX_IMPORT_ROWS } from '../../../../shared/import/limits'
import { readImportFile } from '../../../../shared/import/sourceFile'
import { DEFAULT_SM2_CONFIG,getScheduler } from '../../../../shared/study/scheduling'
import type { KanjiRepositoryRecords } from '../../storage/kanjiRecords'
import { createKanjiRepository } from '../../storage/kanjiRepository'
import { seedKanjiFolderFixture } from '../../storage/tests/kanjiRepositoryTests'
import { kanjiReviewEventId } from '../../storage/kanjiReviewHistory'
import { KANJI_IMPORT_EXAMPLE,buildKanjiImportBatch,parseKanjiImport,suggestKanjiMapping,validateKanjiImport,validateKanjiMapping } from '../kanjiImport'

export async function runKanjiImportTests(makeRepo:()=>Promise<MultiScopeStudyRepository<KanjiRepositoryRecords>>=async()=>createMemoryRepository<KanjiRepositoryRecords>()){
  let passed=0
  const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failures.push(name);console.error(name)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rejects=async(fn:()=>unknown)=>{try{await fn();return false}catch{return true}}
  const preview=(text:string,existing:readonly {character:string}[]=[])=>{
    const doc=parseKanjiImport(text)
    return validateKanjiImport(doc,suggestKanjiMapping(doc),existing)
  }
  const doc=parseKanjiImport(KANJI_IMPORT_EXAMPLE),mapping=suggestKanjiMapping(doc)
  const sample=validateKanjiImport(doc,mapping,[])
  check('Sample header and TSV detection',doc.hasHeader&&doc.delimiter==='\t'&&doc.rows.length===3)
  check('All six columns mapped in order',eq(Object.values(mapping),[0,1,2,3,4,5]))
  check('Sample rows all valid',sample.summary.valid===3)
  check('Slash readings parsed',eq(sample.rows[0].input.kunyomi,['ちち','とう']))
  check('Multiple On readings parsed',eq(sample.rows[2].input.onyomi,['セイ','ショウ']))
  check('Meaning comma preserved in TSV',sample.rows[2].input.meaning==='Life, birth')
  const minimal=preview('父\tFather')
  check('Headerless two-column source accepted',minimal.summary.valid===1&&minimal.rows[0].input.character==='父')
  check('Missing reading and level fields remain optional',eq(minimal.rows[0].input,{character:'父',meaning:'Father',onyomi:[],kunyomi:[]}))
  check('Minimal header accepted',preview('Kanji\tEnglish meaning\n父\tFather').summary.valid===1)
  const reordered=preview('Meaning,音読み,漢字,JLPT,訓読み\n"Life, birth","せい, ショウ",生,ｎ５,"イ / う, なま"')
  check('Reordered CSV and Japanese aliases detected',reordered.summary.valid===1&&reordered.rows[0].input.character==='生')
  check('Quoted CSV commas kept in meaning',reordered.rows[0].input.meaning==='Life, birth')
  check('On readings normalized from hiragana',eq(reordered.rows[0].input.onyomi,['セイ','ショウ']))
  check('Kun readings normalized and mixed separators accepted',eq(reordered.rows[0].input.kunyomi,['い','う','なま']))
  check('JLPT normalizes lowercase and fullwidth input',reordered.rows[0].input.jlpt==='N5')
  check('Curly and spaced reading headers supported',preview('Kanji\tMeaning\tOn’yomi\tKun yomi\n山\tMountain\tサン\tやま').summary.valid===1&&preview('Kanji\tMeaning\tOn’yomi\tKun yomi\n山\tMountain\tサン\tやま').rows[0].input.kunyomi[0]==='やま')
  check('Quoted multiline reading cells',eq(preview('Kanji\tMeaning\tOnyomi\n生\tLife\t"セイ\nショウ"').rows[0].input.onyomi,['セイ','ショウ']))
  check('Repeated normalized readings deduplicate in source order',eq(preview('生\tLife\tセイ / せい, ショウ／しょう').rows[0].input.onyomi,['セイ','ショウ']))
  check('Supplementary-plane ideograph accepted',preview('𠮷\tLuck').summary.valid===1)
  check('Compatibility ideograph kept distinct',preview('神\tGod\n神\tGod').summary.valid===2)
  check('Unknown columns with header ignored rather than persisted',eq(preview('Kanji\tMeaning\tRadical\tStroke count\n山\tMountain\t山\t3').rows[0].input,{character:'山',meaning:'Mountain',onyomi:[],kunyomi:[]}))
  const note='**Usage**\n- 山[やま]'
  const notesPreview=preview('Kanji\tMeaning\tNotes\n山\tMountain\t"'+note+'"\n川\tRiver\n火\tFire\t')
  check('Formatted multiline TSV Notes preserved',notesPreview.rows[0].input.notes===note&&notesPreview.rows[0].status==='valid')
  check('Blank and omitted Notes are optional',notesPreview.summary.valid===3&&notesPreview.rows.slice(1).every(row=>row.input.notes===undefined))
  check('Headerless six-column Notes supported',preview('山\tMountain\tサン\tやま\tN5\tMountain note').rows[0].input.notes==='Mountain note')
  check('Reordered Notes alias with quoted CSV',preview('Description,Meaning,Kanji\n"One, two\n*Example*",Mountain,山').rows[0].input.notes==='One, two\n*Example*')
  check('Notes do not affect duplicate identity',preview('Kanji\tMeaning\tNotes\n山\tMountain\tFirst\n山\tPeak\tSecond').rows[1].status==='duplicate')
  const header='Kanji\tMeaning\tOnyomi\tKunyomi\tJLPT\n'
  const mixed=preview(header+[
    ' 父 \tNew meaning\tフ\tちち\tN5',
    '山\tMountain\tサン\tやま\tN5',
    '山\tDifferent meaning\tサン\tやま\tN4',
    '川\t\tセン\tかわ\tN5',
    '川\tRiver\tセン\tかわ\tN5',
    '月日\tDate\tゲツ\tつき\tN5',
    'あ\tKana\tア\t\tN5',
    '食\tEat\tショク\tた.べる\tN5',
    '木\tTree\tmoku\tき\tN5',
    '水\tWater\tスイ\tみず\tN9',
    '雨\tRain\tウ\tあめ\tN5\textra',
    '火\tFire\tカ\tひ\t'
  ].join('\n'),[{character:'父'}])
  check('Existing character wins despite new meaning and surrounding spaces',mixed.rows[0].status==='duplicate')
  check('First valid row reserves identity',mixed.rows[1].status==='valid'&&mixed.rows[2].status==='duplicate')
  check('Invalid earlier row does not reserve identity',mixed.rows[3].status==='invalid'&&mixed.rows[4].status==='valid')
  check('Multiple kanji rejected',mixed.rows[5].status==='invalid')
  check('Kana rejected in character field',mixed.rows[6].status==='invalid')
  check('Okurigana notation rejected',mixed.rows[7].status==='invalid')
  check('Romaji rejected',mixed.rows[8].status==='invalid')
  check('Invalid JLPT shown verbatim and row rejected',mixed.rows[9].status==='invalid'&&mixed.rows[9].input.jlpt==='N9')
  check('Unexpected extra column rejected',mixed.rows[10].status==='invalid')
  check('Blank JLPT accepted',mixed.rows[11].status==='valid'&&mixed.rows[11].input.jlpt===undefined)
  check('Accurate mixed summary',eq(mixed.summary,{total:12,valid:3,duplicate:2,invalid:7,warningRows:0}))
  check('Missing character mapping blocked',validateKanjiMapping({...mapping,character:null},6).length===1)
  check('Missing meaning mapping blocked',validateKanjiMapping({...mapping,meaning:null},6).length===1)
  check('Optional mappings may all be absent',validateKanjiMapping({...mapping,onyomi:null,kunyomi:null,jlpt:null,notes:null},6).length===0)
  check('Duplicate source column blocked',validateKanjiMapping({...mapping,meaning:0},6).length===1)
  check('Out-of-range mapping blocked',validateKanjiMapping({...mapping,jlpt:10},6).length===1)
  check('Invalid mapping never marks row valid',validateKanjiImport(doc,{...mapping,meaning:null},[]).summary.invalid===3)
  check('Unclosed quotes rejected',await rejects(()=>parseKanjiImport('Kanji,Meaning\n山,"Mountain',{delimiter:','})))
  check('Header-only source has zero data rows',parseKanjiImport('Kanji\tMeaning').rows.length===0)
  check('Explicit headerless CSV supported',parseKanjiImport('山,Mountain',{delimiter:',',hasHeader:false}).rows.length===1)
  check('UTF-8 BOM accepted',preview('\uFEFFKanji\tMeaning\n山\tMountain').summary.valid===1)
  check('Shared row limit enforced',await rejects(()=>parseKanjiImport('山\tMountain\n'.repeat(MAX_IMPORT_ROWS+1),{delimiter:'\t',hasHeader:false})))
  const large=Array.from({length:2000},(_,i)=>String.fromCodePoint(0x4e00+i)+'\tMeaning').join('\n')
  check('Large unique input validated without duplicate scans',preview(large).summary.valid===2000)
  const upload=await readImportFile(new File([KANJI_IMPORT_EXAMPLE],'kanji.tsv'))
  check('Shared file upload feeds Kanji adapter',preview(upload.text).summary.valid===3)
  check('Full editor reading headings map',preview("Kanji\tMeaning\tOn'yomi (Chinese reading)\tKun'yomi (Japanese reading)\n山\tMountain\tサン\tやま").rows[0].input.onyomi[0]==='サン')
  const {utils,write}=await import('xlsx')
  const workbook=utils.book_new()
  utils.book_append_sheet(workbook,utils.aoa_to_sheet([['Kanji','Meaning','Onyomi','Kunyomi','JLPT','Notes'],['生','Life, birth','セイ\nショウ','い / う','n5',note]]),'First')
  utils.book_append_sheet(workbook,utils.aoa_to_sheet([['Kanji','Meaning'],['海','Sea']]),'Second')
  const bytes=write(workbook,{bookType:'xlsx',type:'array'}) as ArrayBuffer
  const excel=await readImportFile(new File([bytes],'kanji.xlsx'))
  const excelDocument=parseKanjiImport(excel.text,excel.options)
  const excelPreview=validateKanjiImport(excelDocument,suggestKanjiMapping(excelDocument),[])
  check('Excel first sheet only is imported',excelPreview.summary.valid===1&&excelPreview.rows[0].input.character==='生')
  check('Excel preserves multiline readings and meaning punctuation',eq(excelPreview.rows[0].input.onyomi,['セイ','ショウ'])&&excelPreview.rows[0].input.meaning==='Life, birth')
  check('Excel preserves Notes with formatting and newlines',excelPreview.rows[0].input.notes===note)
  const nav=resolveImportNavigation({currentStep:0,targetStep:3,text:'Kanji\tMeaning\n山\t',options:{},document:null,mapping,parse:parseKanjiImport,suggestMapping:suggestKanjiMapping,validateMapping:validateKanjiMapping,hasValidRows:(d,m)=>validateKanjiImport(d,m,[]).summary.valid>0})
  check('All-invalid source cannot skip preview to folders',nav.step===2&&!!nav.error)
  check('Valid source supports direct navigation to folders',resolveImportNavigation({currentStep:0,targetStep:3,text:KANJI_IMPORT_EXAMPLE,options:{},document:null,mapping,parse:parseKanjiImport,suggestMapping:suggestKanjiMapping,validateMapping:validateKanjiMapping,hasValidRows:(d,m)=>validateKanjiImport(d,m,[]).summary.valid>0}).step===3)

  const repo=await makeRepo(),service=createKanjiRepository(repo)
  const scope=(feature:string)=>({collectionId:'local-user',feature})
  const all={kind:'page',filter:{kind:'all'},limit:100} as const
  await seedKanjiFolderFixture(repo)
  const empty=await service.read(),lesson=empty.nodes.find(n=>n.type==='lesson')!.id
  const otherLesson=empty.nodes.find(n=>n.type==='lesson'&&n.id!==lesson)!.id
  // Existing entry, actual scheduler transition and recorded history.
  await service.commit(await service.prepareCreate('seed-entry',empty,buildKanjiImportBatch(minimal,['shared-custom'],()=> 'old'),10))
  const seed=await service.read(),card=seed.cards[0]
  const state={...card.scheduling,dueAt:card.dueAt}
  const next=getScheduler('sm2').rate(state,'good',{now:10,seed:card.id},DEFAULT_SM2_CONFIG).state
  const event:ReviewHistoryRecord={id:kanjiReviewEventId(card.id,0),cardId:card.id,sequence:0,timestamp:10,rating:'good',mode:'scheduled',
    intervalBefore:state.intervalMinutes,intervalAfter:next.intervalMinutes,stageBefore:state.stage,stageAfter:next.stage,schedulerId:'sm2',schedulerVersion:1}
  const {dueAt,...scheduling}=next
  await repo.commit({scope:scope('kanji'),expectedRevision:seed.kanjiRevision,operationId:'seed-history',mutations:[{store:'cards',kind:'replace',record:{...card,dueAt,scheduling}},{store:'reviewHistory',kind:'insert',record:event}]})
  for(const feature of ['vocabulary','grammar'])await repo.commit({scope:scope(feature),expectedRevision:null,operationId:'seed-foreign',mutations:[{store:'entries',kind:'insert',record:{...seed.entries[0],id:'foreign'}}]})
  const before=await service.read(),historyBefore=await repo.read(scope('kanji'),'reviewHistory',all)
  const foreignBefore=await Promise.all(['vocabulary','grammar'].map(f=>repo.read(scope(f),'entries',all)))
  let id=0
  const batch=buildKanjiImportBatch(mixed,[lesson,'shared-custom'],()=> 'import-'+(++id))
  check('Batch selects only valid rows in source order',eq(batch.map(r=>r.input.character),['山','川','火']))
  check('Batch copies selected folders independently',eq(batch[0].folderIds,[lesson,'shared-custom'])&&batch[0].folderIds!==batch[1].folderIds)
  check('Preview and batch preparation never write',eq((await service.read()).entries,before.entries))
  check('Invalid folder rejects entire batch',await rejects(()=>service.prepareCreate('bad-folder',before,[batch[0],{...batch[1],folderIds:['missing']}],20)))
  check('Two academic lessons reject entire batch',await rejects(()=>service.prepareCreate('two-lessons',before,[{...batch[0],folderIds:[lesson,otherLesson]}],20)))
  check('Existing character rejects entire attempted batch',await rejects(()=>service.prepareCreate('duplicate',before,[batch[0],{...batch[1],input:{character:'父',meaning:'Father',onyomi:[],kunyomi:[]}}],20)))
  check('Rejected plans leave original data unchanged',eq((await service.read()).entries,before.entries)&&eq((await service.read()).cards,before.cards))
  const plan=await service.prepareCreate('import',before,batch,20)
  const stale=await service.prepareCreate('stale',before,[{id:'stale',input:{character:'海',meaning:'Sea',onyomi:[],kunyomi:[]},folderIds:[]}],20)
  check('Plan stays read-only before commit',eq((await service.read()).entries,before.entries))
  check('Batch writes only new entries, cards and memberships',plan.participants[0].mutations.length===15&&plan.participants[0].mutations.every(m=>m.kind==='insert')&&plan.participants[1].mutations.length===0)
  await service.commit(plan)
  const saved=await service.read()
  check('Three imported entries plus existing entry',saved.entries.length===4&&saved.cards.length===8)
  check('Two independent recall cards per imported kanji',batch.every(r=>eq(saved.cards.filter(c=>c.entryId===r.id).map(c=>c.direction),['english-recall','japanese-recall'])))
  check('New cards have fresh schedule',saved.cards.filter(c=>c.entryId!=='old').every(c=>c.dueAt===20&&c.scheduling.stage==='new'))
  check('Both academic and custom membership per entry',batch.every(r=>eq(saved.effectiveFolderIds.get(r.id),[lesson,'shared-custom'])))
  check('Existing entry and cards preserved',eq(saved.entries[0],before.entries[0])&&eq(saved.cards.filter(c=>c.entryId==='old'),before.cards))
  check('Review history content preserved',eq((await repo.read(scope('kanji'),'reviewHistory',all)).records,historyBefore.records))
  check('Shared folder revision stays unchanged',saved.folderRevision===before.folderRevision)
  check('Foreign module records unchanged',eq(await Promise.all(['vocabulary','grammar'].map(f=>repo.read(scope(f),'entries',all))),foreignBefore))
  check('Exact replay does not duplicate entries',(await service.commit(plan)).replayed&&(await service.read()).entries.length===4)
  check('Stale module revision fails without writes',await rejects(()=>service.commit(stale))&&(await service.read()).entries.length===4)
  check('Reimport marks prior entries duplicate',preview('父\tFather\n山\tMountain\n川\tRiver\n火\tFire',saved.entries).summary.duplicate===4)
  const fallback=buildKanjiImportBatch(preview('Kanji\tMeaning\tNotes\n海\tSea\t"'+note+'"'),[],()=> 'fallback')
  const staleFolder=await service.prepareCreate('stale-folder',saved,fallback,30)
  const shared=createSharedFolderRepository(repo,'local-user',()=>[])
  const rename=await shared.prepareRename('rename-folder','shared-custom','Renamed',2)
  await repo.commit(rename!)
  check('Stale shared folder revision blocks entire transaction',await rejects(()=>service.commit(staleFolder))&&(await service.read()).entries.length===4)
  await service.commit(await service.prepareCreate('fallback',await service.read(),fallback,30))
  const after=await service.read()
  check('No chosen folder uses derived Custom Content root',eq(after.effectiveFolderIds.get('fallback'),[CUSTOM_CONTENT_FOLDER_ID])&&!after.memberships.some(m=>m.entryId==='fallback'))
  check('Imported Notes persist after repository commit',after.entries.find(entry=>entry.id==='fallback')?.notes===note)
  check('Second import preserves previous entries/cards',eq(after.entries.slice(0,4),saved.entries)&&eq(after.cards.slice(0,8),saved.cards))
  return {passed,failed:failures.length,failures}
}
