/**
 * Item-level removal event shape for project detail child components.
 *
 * There is no verified backend item-delete contract. Remove controls stay visible
 * but disabled; the detail page ignores residual `removed` events (no local hide,
 * no logging, no API call). Whole-project delete uses `ProjectsService.remove`.
 */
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
  /** Identity images only: the identity button that owns the image. */
  parentId?: string;
}
