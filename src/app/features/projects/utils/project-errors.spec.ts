import { describe, expect, it } from 'vitest';

import { blankProject } from '../models/project.model';
import {
  apiBodyField,
  identityBodyErrorMessage,
  identityTitleErrorMessage,
  pointTitleBodyErrorMessage,
  clearServerErrorPaths,
  clearServerErrorPrefix,
  firstFieldErrorMessage,
  localeFromServerPath,
  projectStepIndexForServerPath,
  serverErrorMessage,
  serverErrorPrefixMessage,
} from './project-errors';

describe('project-errors', () => {
  it('reads exact and prefixed server messages', () => {
    const errors = {
      slug: ['bad slug'],
      'meta_keywords.ar.0': ['too long'],
    };
    expect(serverErrorMessage(errors, 'slug')).toBe('bad slug');
    expect(serverErrorPrefixMessage(errors, 'meta_keywords.ar')).toBe('too long');
    expect(firstFieldErrorMessage(errors)).toBe('bad slug');
    expect(firstFieldErrorMessage({})).toBe('');
  });

  it('clears exact paths and prefixes', () => {
    const errors = {
      slug: ['bad'],
      'title.ar': ['required'],
      'meta_keywords.ar.0': ['long'],
    };
    expect(clearServerErrorPaths(errors, ['slug'])).toEqual({
      'title.ar': ['required'],
      'meta_keywords.ar.0': ['long'],
    });
    expect(clearServerErrorPrefix(errors, 'meta_keywords.ar')).toEqual({
      slug: ['bad'],
      'title.ar': ['required'],
    });
  });

  it('clears only the exact key: other languages, indexes, lists and nested keys survive', () => {
    const errors = {
      'overview_cards.0.description.ar': ['ar error'],
      'overview_cards.0.description.en': ['en error'],
      'overview_cards.1.description.en': ['other card'],
      'overview_cards.0.title.en': ['title error'],
      'challenges.0.short_description.en': ['other list'],
      'meta_keywords.en.0': ['nested'],
    };
    expect(clearServerErrorPaths(errors, ['overview_cards.0.description.en'])).toEqual({
      'overview_cards.0.description.ar': ['ar error'],
      'overview_cards.1.description.en': ['other card'],
      'overview_cards.0.title.en': ['title error'],
      'challenges.0.short_description.en': ['other list'],
      'meta_keywords.en.0': ['nested'],
    });
    expect(clearServerErrorPaths(errors, ['meta_keywords.en'])).toEqual(errors);
    expect(clearServerErrorPaths(errors, [])).toBe(errors);
    expect(Object.keys(errors)).toHaveLength(6);
  });

  it('maps server paths to locale and wizard steps', () => {
    expect(localeFromServerPath('title.ar')).toBe('ar');
    expect(localeFromServerPath('meta_keywords.en.0')).toBe('en');
    expect(projectStepIndexForServerPath('title.ar')).toBe(0);
    expect(projectStepIndexForServerPath('challenges.0.title.ar')).toBe(1);
    expect(projectStepIndexForServerPath('gallery.0.image')).toBe(2);
    expect(projectStepIndexForServerPath('features.0.title.en')).toBe(3);
    expect(projectStepIndexForServerPath('results.0.value.ar')).toBe(4);
    expect(projectStepIndexForServerPath('identity_items.0.title.ar')).toBe(5);
    expect(projectStepIndexForServerPath('slug')).toBe(6);
  });

  it('names the API body field of every point list', () => {
    expect(apiBodyField('aboutCards')).toBe('description');
    expect(apiBodyField('results')).toBe('value');
    expect(apiBodyField('categories')).toBe('short_description');
    expect(apiBodyField('challenges')).toBe('short_description');
    expect(apiBodyField('solutions')).toBe('short_description');
    expect(apiBodyField('features')).toBe('short_description');
  });

  it('reads overview card body errors from description, not short_description', () => {
    const project = blankProject();
    const copy = (key: string) => key;
    const errors = {
      'overview_cards.0.description.ar': ['bad description'],
      'overview_cards.0.short_description.ar': ['stale key'],
    };
    expect(pointTitleBodyErrorMessage(project, 'aboutCards', 0, 'body', 'ar', errors, copy)).toBe(
      'bad description',
    );
    expect(
      pointTitleBodyErrorMessage(
        project,
        'aboutCards',
        0,
        'body',
        'ar',
        { 'overview_cards.0.short_description.ar': ['stale key'] },
        copy,
      ),
    ).toBe('');
    expect(pointTitleBodyErrorMessage(project, 'aboutCards', 0, 'title', 'ar', errors, copy)).toBe(
      '',
    );
  });

  it('shows only the active-language server error for point lists', () => {
    const project = blankProject();
    const copy = (key: string) => key;
    const errors = {
      'overview_cards.0.description.ar': ['ar error'],
      'overview_cards.0.description.en': ['en error'],
    };
    const body = (language: 'ar' | 'en', source: Record<string, string[]> = errors) =>
      pointTitleBodyErrorMessage(project, 'aboutCards', 0, 'body', language, source, copy);
    expect(body('ar')).toBe('ar error');
    expect(body('en')).toBe('en error');
    expect(body('en', { 'overview_cards.0.description.ar': ['ar error'] })).toBe('');
    expect(body('ar', { 'overview_cards.0.description.en': ['en error'] })).toBe('');
  });

  it('shows only the active-language server error for identity items', () => {
    const project = { ...blankProject(), identityButtons: [] };
    const copy = (key: string) => key;
    const errors = {
      'identity_items.0.title.ar': ['title ar'],
      'identity_items.0.title.en': ['title en'],
      'identity_items.0.short_description.ar': ['body ar'],
    };
    expect(identityTitleErrorMessage(project, 0, 'ar', errors, copy)).toBe('title ar');
    expect(identityTitleErrorMessage(project, 0, 'en', errors, copy)).toBe('title en');
    expect(identityBodyErrorMessage(project, 0, 'ar', errors, copy)).toBe('body ar');
    expect(identityBodyErrorMessage(project, 0, 'en', errors, copy)).toBe('');
  });
});
