import type { ProjectDetailRemoval } from './project-detail-local-edits';

describe('ProjectDetailRemoval', () => {
  it('describes item-level remove events without a local-edits helper', () => {
    const removal: ProjectDetailRemoval = { kind: 'aboutCard', id: 'card-1' };
    expect(removal.kind).toBe('aboutCard');
    expect(removal.parentId).toBeUndefined();
  });
});
