import ModalDialog from '../components/ModalDialog'
import DataSourcesList from './DataSourcesList'
import type { DataSource } from './dataSources'

export default function DataSourcesDialog({sources,onClose}:{sources:readonly DataSource[];onClose:()=>void}) {
  return <ModalDialog title="Data Sources & Licenses" onClose={onClose}
    actions={<button type="button" className="primary-button" onClick={onClose}>Got it</button>}>
    <DataSourcesList sources={sources}/>
  </ModalDialog>
}
