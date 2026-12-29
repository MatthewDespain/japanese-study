import NotesText from './NotesText'
import './notes.css'

export default function NotesPanel({notes,className='entry-notes-panel'}:{notes?:string;className?:string}){
  return <section className={className}><h3>Notes</h3>{notes?.trim()?<NotesText text={notes}/>:<p className="entry-notes-empty">—</p>}</section>
}
