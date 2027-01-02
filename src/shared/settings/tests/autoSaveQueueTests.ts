import { createAutoSaveQueue } from '../repository/autoSaveQueue'
import type { AutoSaveStatus } from '../repository/autoSaveQueue'
import { RepositoryError } from '../../storage/repository/contracts'

export async function runAutoSaveQueueTests(){
  let passed=0,failed=0
  function check(name:string,valid:boolean){if(valid)passed++;else{failed++;console.error(name)}}
  const writes:number[]=[]
  const reports:(AutoSaveStatus|null)[]=[]
  let release:()=>void=()=>{}
  const gate=new Promise<void>(resolve=>{release=resolve})
  const queue=createAutoSaveQueue<number>(async value=>{writes.push(value);if(value===2)await gate},status=>reports.push(status),60_000)
  queue.submit(1);queue.submit(2)
  check('Rapid changes coalesce before a write',writes.length===0)
  const first=queue.flush()
  check('Flush starts the latest value only',writes.join(',')==='2')
  queue.submit(3);queue.submit(4)
  check('Second flush does not create a parallel write',queue.flush()===first&&writes.join(',')==='2')
  release();await first
  check('Latest pending draft follows verified prior write',writes.join(',')==='2,4')
  check('Successful queue reports saved',reports.at(-1)?.kind==='saved')
  queue.submit(5);queue.cancelPending();await queue.flush()
  check('Invalid draft cancels pending valid write',writes.join(',')==='2,4')
  let tries=0
  const errors:(AutoSaveStatus|null)[]=[]
  const retry=createAutoSaveQueue<number>(async value=>{if(++tries===1)throw new Error('Temporary failure');writes.push(value)},status=>errors.push(status),60_000)
  retry.submit(6);await retry.flush()
  check('Failed write reports error rather than success',errors.at(-1)?.kind==='error')
  await retry.flush()
  check('Retry preserves unsaved value',writes.at(-1)===6&&errors.at(-1)?.kind==='saved')
  let conflicts=0
  const conflict=createAutoSaveQueue<number>(async()=>{conflicts++;throw new RepositoryError('conflict','Revision changed')},status=>errors.push(status),60_000)
  conflict.submit(7);await conflict.flush()
  conflict.submit(8);await conflict.flush()
  check('Conflict blocks stale attempts and requests reload',conflicts===1&&errors.at(-1)?.kind==='reload')
  conflict.reset();conflict.submit(9);await conflict.flush()
  check('Reload reopens the queue',conflicts===2)
  return {passed,failed}
}
