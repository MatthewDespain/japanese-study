/** Reference records are immutable, replaceable public data. They never belong
 * to KanjiEntry, study cards, folder memberships or collection backups. */
export type KanjiGrade=1|2|3|4|5|6|8|9|10
export interface KanjiMetadata {
  readonly character:string
  readonly grade?:KanjiGrade
  readonly strokeCount:number
  readonly radicalNumber:number
  readonly frequencyRank?:number|null
}
export type RadicalClassification='general'|'jis'|'nelson'|'tradit'
export interface RadicalComponent {
  readonly element:string|null
  readonly classification:RadicalClassification
  /** One-based indices into the ordered stroke geometry; may be disjoint. */
  readonly strokes:readonly number[]
}
export interface KanjiComponent {
  readonly element:string|null
  readonly original?:string
  readonly part?:string
  readonly number?:string
  readonly position?:string
  readonly strokes:readonly number[]
  readonly children:readonly KanjiComponent[]
}
export interface KanjiDiagram {
  readonly character:string
  readonly viewBox:readonly [number,number,number,number]
  readonly paths:readonly string[]
  readonly radicals:readonly RadicalComponent[]
  readonly components?:readonly KanjiComponent[]
  readonly strokeNumbers?:readonly (readonly [number,number])[]
}
export interface ReferenceSourceVersion {
  readonly version:string
  readonly sha256:string
  readonly count:number
}
export interface RadicalConversionWarning {
  readonly character:string
  readonly groupId:string
  readonly reason:string
}
export interface KanjiReferenceManifest {
  readonly schemaVersion:1|2
  readonly metadata:ReferenceSourceVersion
  readonly diagrams:ReferenceSourceVersion
  readonly diagramCharacters:readonly string[]
  readonly diagramStorage?:{readonly kind:'packed-v1';readonly shardSize:128}
  readonly radicalWarnings?:readonly RadicalConversionWarning[]
}
export interface KanjiReferenceProvider {
  catalog():Promise<ReadonlyMap<string,KanjiMetadata>>
  diagram(character:string):Promise<KanjiDiagram|null>
  manifest():Promise<KanjiReferenceManifest>
}
export type ReferenceResult<T>=
  |{kind:'ready';value:T}
  |{kind:'missing'}
  |{kind:'unavailable';message:string}
