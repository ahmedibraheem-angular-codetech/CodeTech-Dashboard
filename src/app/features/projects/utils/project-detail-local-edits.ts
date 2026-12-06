export type ProjectDetailRemovalKind =
  | 'aboutCard'
  | 'challenge'
  | 'tool'
  | 'feature'
  | 'galleryImage'
  | 'identityButton'
  | 'identityImage';

export interface ProjectDetailRemoval {
  kind: ProjectDetailRemovalKind;
  id: string;
  parentId?: string;
}
