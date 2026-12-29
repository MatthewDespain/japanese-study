import StructuredEntryOrganizeDialog from '../../../../shared/folders/components/StructuredEntryOrganizeDialog'
import type { ComponentProps } from 'react'
export default function GrammarOrganizeDialog(props:Omit<ComponentProps<typeof StructuredEntryOrganizeDialog>,'module'>) {
  return <StructuredEntryOrganizeDialog module="grammar" {...props}/>
}
