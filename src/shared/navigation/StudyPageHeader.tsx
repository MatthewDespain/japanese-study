import type { ReactNode } from 'react'
import PageHeader from '../components/PageHeader'

/** One header band for the title, optional statistics, and study navigation.
 *  A module can use the title alone before its study functionality is ready. */
export default function StudyPageHeader({title,japanese,statistics,tabs}:{
  title:string
  japanese:string
  statistics?:ReactNode
  tabs?:ReactNode
}) {
  return <div className="study-page-header">
    <div className="study-page-header-inner">
      <div className="study-page-heading">
        <div className="study-page-title">
          <PageHeader title={title} japanese={japanese}/>
        </div>
        {statistics}
      </div>
      {tabs}
    </div>
  </div>
}
