import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import Settings from '../Settings'
import LocalProfileProvider from '../../../shared/profile/context/LocalProfileProvider'
import DataSourcesList from '../../../shared/reference/DataSourcesList'
import { DATA_SOURCES } from '../../../shared/reference/dataSources'

export function runDataSourcesSettingsTests(){
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  const html=renderToStaticMarkup(<MemoryRouter initialEntries={['/settings?section=licenses']}><LocalProfileProvider><Settings/></LocalProfileProvider></MemoryRouter>)
  const credits=renderToStaticMarkup(<DataSourcesList sources={DATA_SOURCES}/>)
  check('Settings provides an accessible dedicated attribution section',html.includes('Data Sources &amp; Licenses')&&html.includes(credits))
  check('Both original names, credits, source and license links are shown',DATA_SOURCES.length===2&&DATA_SOURCES.every(source=>[source.name,source.copyright,source.url,source.license,source.licenseUrl].every(value=>credits.includes(value))))
  check('Dataset notes link appears just once', (credits.match(/href="\/kanji-reference\/ATTRIBUTION.md"/g)||[]).length===1)
  check('Both sources provide original attribution information links', DATA_SOURCES.every(source=>!!source.attributionUrl&&credits.includes(source.attributionUrl))&&(credits.match(/Source attribution and license information/g)||[]).length===2)
  check('Adaptation notes are on a dedicated footer line',credits.includes('licenses.<span class="data-source-notes-line"'))
  return {passed,failed}
}
