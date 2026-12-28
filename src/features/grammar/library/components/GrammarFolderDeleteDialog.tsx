import SharedFolderDeleteDialog from '../../../../shared/folders/components/SharedFolderDeleteDialog'
import type { FolderDeletionPreview } from '../../storage/grammarFolderManagement'

// Compatibility component; UI and automatic impact preparation are shared.
export default function GrammarFolderDeleteDialog(props:{
  names:readonly string[];prepare:()=>Promise<FolderDeletionPreview>;commit:(preview:FolderDeletionPreview)=>Promise<void>;onClose:()=>void;blocked:boolean
}) {
  return <SharedFolderDeleteDialog {...props}/>
}
