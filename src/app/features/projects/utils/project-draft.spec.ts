import { blankProject, localeText } from '../models/project.model';
import {
  clearLocalizedSlotImage,
  clearSharedSlotImage,
  draftSetAboutSubject,
  draftSetPointImage,
  draftSetSeo,
  setSharedSlotImage,
  mapAtIndex,
  patchItemLocaleField,
  removeKeepingMinOne,
  setLocalizedSlotImage,
  withProjectImage,
  withoutProjectImage,
  writeLocaleText,
} from './project-draft';

describe('project-draft helpers', () => {
  it('writes a single locale without dropping the other', () => {
    expect(writeLocaleText(localeText('أ', 'A'), 'ar', 'ب')).toEqual({ ar: 'ب', en: 'A' });
  });

  it('maps and patches list items by index', () => {
    const items = [{ title: localeText('أ', 'A') }, { title: localeText('ب', 'B') }];
    expect(
      mapAtIndex(items, 0, (item) => ({ ...item, title: localeText('ج', 'C') }))[0]?.title,
    ).toEqual(localeText('ج', 'C'));
    expect(patchItemLocaleField(items, 1, 'title', 'en', 'Bee')[1]?.title).toEqual(
      localeText('ب', 'Bee'),
    );
  });

  it('sets and clears project images including localized slots', () => {
    const image = withProjectImage(
      { imageName: 'x', imageUrl: 'y', imageUuid: 'z' },
      { name: 'n.png', url: 'blob:n' },
    );
    expect(image.imageUuid).toBeNull();
    expect(withoutProjectImage(image).imageUrl).toBe('');

    const cards = blankProject().aboutCards;
    const withAr = setLocalizedSlotImage(cards, 0, 'ar', { name: 'ar.png', url: 'blob:ar' });
    expect(withAr[0]?.image.ar.imageName).toBe('ar.png');
    expect(clearLocalizedSlotImage(withAr, 0, 'ar')[0]?.image.ar.imageName).toBe('');
  });

  it('writes and clears single-file item images on both language tabs', () => {
    const cards = blankProject().aboutCards;
    const withEn = setSharedSlotImage(cards, 0, { name: 'en.png', url: 'blob:en' });
    expect(withEn[0]?.image.ar).toMatchObject({ imageUrl: 'blob:en', imageUuid: null });
    expect(withEn[0]?.image.en).toMatchObject({ imageUrl: 'blob:en', imageUuid: null });
    expect(withEn[0]?.image.ar).not.toBe(withEn[0]?.image.en);
    const cleared = clearSharedSlotImage(withEn, 0);
    expect(cleared[0]?.image.ar.imageUrl).toBe('');
    expect(cleared[0]?.image.en.imageUrl).toBe('');
  });

  it('replaces an older Arabic image when a new one is picked on the English tab', () => {
    const project = blankProject();
    project.features[0]!.image = {
      ar: { imageUrl: 'https://cdn/old.png', imageName: 'old.png', imageUuid: 'old' },
      en: { imageUrl: 'https://cdn/old.png', imageName: 'old.png', imageUuid: 'old' },
    };
    const next = draftSetPointImage(project, 'features', 0, { name: 'new.png', url: 'blob:new' });
    expect(next.features[0]?.image.ar).toMatchObject({ imageUrl: 'blob:new', imageUuid: null });
    expect(project.features[0]?.image.ar.imageUuid).toBe('old');
  });

  it('writes the slug to both languages and other SEO fields to one', () => {
    const project = blankProject();
    const slugged = draftSetSeo(project, 'slug', 'ar', 'my-project');
    expect(slugged.seo.slug).toEqual(localeText('my-project', 'my-project'));
    const titled = draftSetSeo(slugged, 'title', 'en', 'Title');
    expect(titled.seo.title).toEqual(localeText('', 'Title'));
  });

  it('keeps at least one item when removing', () => {
    expect(removeKeepingMinOne([1], 0)).toEqual([1]);
    expect(removeKeepingMinOne([1, 2, 3], 1)).toEqual([1, 3]);
  });

  it('writes the create-mode card subject in the active locale only', () => {
    const project = blankProject();
    const next = draftSetAboutSubject(project, 0, 'ar', 'موضوع');
    expect(next.aboutCards[0]?.subjectInput).toEqual(localeText('موضوع', ''));
    expect(next.aboutCards[0]?.title).toEqual(project.aboutCards[0]?.title);
  });

  it('starts an edited card subject from the loaded one so the other language is kept', () => {
    const project = blankProject();
    const loaded = {
      ...project,
      aboutCards: [{ ...project.aboutCards[0]!, subject: localeText('موضوع', 'Subject') }],
    };
    const next = draftSetAboutSubject(loaded, 0, 'ar', 'موضوع جديد');
    expect(next.aboutCards[0]?.subjectInput).toEqual(localeText('موضوع جديد', 'Subject'));
    expect(next.aboutCards[0]?.subject).toEqual(localeText('موضوع', 'Subject'));
  });
});
