import { tabAfterRemoval } from './project-editor-tabs';

describe('tabAfterRemoval', () => {
  it('keeps the same item active when an earlier tab is removed', () => {
    expect(tabAfterRemoval(3, 0, 3)).toBe(2);
  });

  it('keeps the active index when a later tab is removed', () => {
    expect(tabAfterRemoval(1, 3, 3)).toBe(1);
  });

  it('activates the previous tab when the active tab is removed', () => {
    expect(tabAfterRemoval(2, 2, 3)).toBe(1);
  });

  it('stays on the first tab when the first active tab is removed', () => {
    expect(tabAfterRemoval(0, 0, 2)).toBe(0);
  });

  it('stays in bounds when the last item is replaced by a blank one', () => {
    expect(tabAfterRemoval(0, 0, 1)).toBe(0);
  });
});
