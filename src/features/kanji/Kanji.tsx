import { useEffect, useState } from 'react'
import StudyPageHeader from '../../shared/navigation/StudyPageHeader'
import type { KanjiStorageConnection } from './storage/openKanjiRepository'

type StorageStatus={kind:'loading'}|{kind:'ready';count:number}|{kind:'error';message:string}
function Kanji({openStorage}:{openStorage:()=>Promise<KanjiStorageConnection>}) {
  const [status,setStatus]=useState<StorageStatus>({kind:'loading'})
  useEffect(()=>{
    let disposed=false
    let connection:KanjiStorageConnection|undefined
    void openStorage().then(opened=>{
      if(disposed){opened.close();return}
      connection=opened
      setStatus({kind:'ready',count:opened.snapshot.entries.length})
    }).catch((error:unknown)=>{
      if(!disposed)setStatus({kind:'error',message:error instanceof Error?error.message:String(error)})
    })
    return ()=>{disposed=true;connection?.close()}
  },[openStorage])
  return (
    <div className="page study-page kanji-page study-controls">
      <StudyPageHeader title="Kanji" japanese="漢字"/>
      <section className="card">
        <h2 className="study-module-heading">Kanji library</h2>
        <div className="empty-state">
          {status.kind==='loading'?<p role="status">Opening Kanji storage…</p>:
            status.kind==='error'?<><p role="alert">{status.message}</p><button type="button" onClick={()=>window.location.reload()}>Reload</button></>:
            <><p>{status.count===0?'No kanji added yet.':status.count+' kanji stored.'}</p><p>Shared storage is ready.</p></>}
        </div>
      </section>
    </div>
  )
}
export default Kanji
