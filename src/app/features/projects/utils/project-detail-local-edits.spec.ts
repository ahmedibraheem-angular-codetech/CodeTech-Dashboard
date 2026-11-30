import {
  blankProject,
  localeText,
  projectGalleryImage,
  projectIdentityButton,
  projectMedia,
  projectPoint,
} from '../models/project.model';
import { ProjectDetailLocalEdits } from './project-detail-local-edits';

// Covers the TEMPORARY, frontend-only detail actions. None of these touch the API.
describe('ProjectDetailLocalEdits', () => {
  const build = () => {
    const project = blankProject();
    project.id = 'p1';
    project.aboutCards = [projectPoint(localeText('أ', 'A')), projectPoint(localeText('ب', 'B'))];
    project.challenges = [projectPoint(), projectPoint()];
    project.features = [projectPoint(), projectPoint()];
    project.tools = [projectMedia(), projectMedia()];
    project.gallery = [projectGalleryImage(), projectGalleryImage()];
    project.identityButtons = [projectIdentityButton(), projectIdentityButton()];
    return project;
  };

  let info: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the very same project while nothing is removed', () => {
    const project = build();
    expect(new ProjectDetailLocalEdits().apply(project)).toBe(project);
  });

  it('toggles featured and logs each change as not persisted', () => {
    const edits = new ProjectDetailLocalEdits();
    edits.toggleFeatured('p1');
    expect(edits.featured()).toBe(true);
    edits.toggleFeatured('p1');
    expect(edits.featured()).toBe(false);
    expect(info.mock.calls.map((call: unknown[]) => call[1])).toEqual([
      { action: 'feature', projectId: 'p1', persisted: false },
      { action: 'unfeature', projectId: 'p1', persisted: false },
    ]);
  });

  it('hides each removed kind without mutating the loaded project', () => {
    const project = build();
    const original = structuredClone(project);
    const edits = new ProjectDetailLocalEdits();
    edits.remove('p1', { kind: 'aboutCard', id: project.aboutCards[0].id });
    edits.remove('p1', { kind: 'challenge', id: project.challenges[0].id });
    edits.remove('p1', { kind: 'feature', id: project.features[0].id });
    edits.remove('p1', { kind: 'tool', id: project.tools[0].id });
    edits.remove('p1', { kind: 'galleryImage', id: project.gallery[0].id });
    edits.remove('p1', { kind: 'identityButton', id: project.identityButtons[1].id });

    const shown = edits.apply(project);

    expect(shown.aboutCards.map((item) => item.id)).toEqual([project.aboutCards[1].id]);
    expect(shown.challenges).toHaveLength(1);
    expect(shown.features).toHaveLength(1);
    expect(shown.tools).toHaveLength(1);
    expect(shown.gallery).toHaveLength(1);
    expect(shown.identityButtons.map((item) => item.id)).toEqual([project.identityButtons[0].id]);
    expect(project).toEqual(original);
  });

  it('removes an identity image only from the button that owns it', () => {
    const project = build();
    const [first, second] = project.identityButtons;
    const image = first.images[0];
    const edits = new ProjectDetailLocalEdits();
    edits.remove('p1', { kind: 'identityImage', id: image.id, parentId: first.id });

    const shown = edits.apply(project);

    expect(shown.identityButtons[0].images.map((item) => item.id)).not.toContain(image.id);
    expect(shown.identityButtons[0].images).toHaveLength(first.images.length - 1);
    expect(shown.identityButtons[1].images).toHaveLength(second.images.length);
  });

  it('logs a delete with the item type, ids and project id', () => {
    new ProjectDetailLocalEdits().remove('p1', {
      kind: 'identityImage',
      id: 'img',
      parentId: 'btn',
    });
    expect(info.mock.calls[0][1]).toEqual({
      action: 'delete',
      itemType: 'identityImage',
      itemId: 'img',
      parentId: 'btn',
      projectId: 'p1',
      persisted: false,
    });
  });

  it('reset drops featured and every removal', () => {
    const project = build();
    const edits = new ProjectDetailLocalEdits();
    edits.toggleFeatured('p1');
    edits.remove('p1', { kind: 'tool', id: project.tools[0].id });
    edits.reset();
    expect(edits.featured()).toBe(false);
    expect(edits.apply(project)).toBe(project);
  });
});
