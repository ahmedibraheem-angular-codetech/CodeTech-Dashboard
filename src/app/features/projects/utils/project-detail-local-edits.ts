import { signal } from '@angular/core';

import type { Project } from '../models/project.model';

/**
 * TEMPORARY, FRONTEND-ONLY. Nothing in this file talks to the API.
 *
 * The details page shows delete icons on items and images. Those actions have no backend
 * endpoint yet, so the page only hides them locally: the change is lost on reload and is never
 * sent to `ProjectsService`. Featuring is not handled here; it uses `ProjectsService.setFeatured`.
 *
 * To integrate later: replace `remove` with the real endpoint (and drop `apply`, which only
 * exists to hide removed items from the loaded project).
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

const TAG = '[Projects details - TEMPORARY local action]';

export class ProjectDetailLocalEdits {
  readonly removed = signal<readonly ProjectDetailRemoval[]>([]);

  remove(projectId: string, removal: ProjectDetailRemoval): void {
    this.removed.update((current) => [...current, removal]);
    console.info(TAG, {
      action: 'delete',
      itemType: removal.kind,
      itemId: removal.id,
      ...(removal.parentId ? { parentId: removal.parentId } : {}),
      projectId,
      persisted: false,
    });
  }

  /** Drops every local change, e.g. when another project is loaded or the page is retried. */
  reset(): void {
    this.removed.set([]);
  }

  /** The project as loaded, minus the items removed locally. Returns the same object if none. */
  apply(project: Project): Project {
    const removed = this.removed();
    if (removed.length === 0) {
      return project;
    }
    const gone = (kind: ProjectDetailRemovalKind, id: string, parentId?: string): boolean =>
      removed.some(
        (item) =>
          item.kind === kind && item.id === id && (item.parentId ?? '') === (parentId ?? ''),
      );
    return {
      ...project,
      aboutCards: project.aboutCards.filter((item) => !gone('aboutCard', item.id)),
      challenges: project.challenges.filter((item) => !gone('challenge', item.id)),
      tools: project.tools.filter((item) => !gone('tool', item.id)),
      features: project.features.filter((item) => !gone('feature', item.id)),
      gallery: project.gallery.filter((item) => !gone('galleryImage', item.id)),
      identityButtons: project.identityButtons
        .filter((button) => !gone('identityButton', button.id))
        .map((button) => ({
          ...button,
          images: button.images.filter((image) => !gone('identityImage', image.id, button.id)),
        })),
    };
  }
}
