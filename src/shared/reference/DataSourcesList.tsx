import type { DataSource } from './dataSources'
import './dataSources.css'

/** The same source cards are displayed in Settings and module-specific help. */
export default function DataSourcesList({ sources }: { sources: readonly DataSource[] }) {
  const notesUrls=[...new Set(sources.flatMap(source=>source.datasetNotesUrl?[source.datasetNotesUrl]:[]))]
  return <div className="data-sources-list">
    {sources.map(source=><article className="data-source" key={source.id}>
      <h3><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a></h3>
      <p>{source.copyright}</p>
      <p>{source.adaptation}</p>
      <p className="data-source-links">
        <a href={source.licenseUrl} target="_blank" rel="noreferrer">{source.license}</a>
        {source.attributionUrl&&<a href={source.attributionUrl} target="_blank" rel="noreferrer">Source attribution and license information</a>}
      </p>
    </article>)}
    <p className="data-source-notice">The adapted datasets remain under their respective licenses.{notesUrls.map(url=><span className="data-source-notes-line" key={url}><a href={url} target="_blank" rel="noreferrer">Dataset attribution and adaptation notes</a>.</span>)}</p>
  </div>
}
