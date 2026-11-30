import {
  clearServerErrorPaths,
  clearServerErrorPrefix,
  localeFromServerPath,
  productStepIndexForServerPath,
  serverErrorMessage,
  serverErrorPrefixMessage,
} from './product-errors';
import { PRODUCT_STEPS } from '../constants/product-steps';

describe('product server errors', () => {
  const errors = {
    slug: ['Invalid slug'],
    'short_description.ar': ['Too long'],
    'meta_keywords.ar.0': ['Max 50'],
    'meta_keywords.en.1': ['Max 50'],
    'sectors.0.image.ar': ['Required'],
    'workflow_steps.1.title.ar': ['Required'],
  } as const;

  it('reads exact and prefixed messages', () => {
    expect(serverErrorMessage(errors, 'slug')).toBe('Invalid slug');
    expect(serverErrorPrefixMessage(errors, 'meta_keywords.ar')).toBe('Max 50');
    expect(serverErrorPrefixMessage(errors, 'meta_keywords.en')).toBe('Max 50');
  });

  it('clears exact paths and prefixes', () => {
    expect(clearServerErrorPaths(errors, ['slug'])).not.toHaveProperty('slug');
    expect(clearServerErrorPrefix(errors, 'meta_keywords.ar')).toEqual({
      slug: ['Invalid slug'],
      'short_description.ar': ['Too long'],
      'meta_keywords.en.1': ['Max 50'],
      'sectors.0.image.ar': ['Required'],
      'workflow_steps.1.title.ar': ['Required'],
    });
  });

  it('maps paths to locale and wizard step', () => {
    expect(localeFromServerPath('short_description.ar')).toBe('ar');
    expect(localeFromServerPath('meta_keywords.en.0')).toBe('en');
    expect(localeFromServerPath('slug')).toBeNull();
    expect(productStepIndexForServerPath('slug')).toBe(7);
    expect(productStepIndexForServerPath('sectors.0.image.ar')).toBe(1);
    expect(productStepIndexForServerPath('workflow_steps.0.title.ar')).toBe(5);
    expect(productStepIndexForServerPath('stats.0.value.ar')).toBe(0);
  });

  describe('wizard step for a server error path', () => {
    const stepIndex = (id: string) => PRODUCT_STEPS.findIndex((step) => step.id === id);

    // Each row is (server path -> the step that actually renders that field).
    it.each([
      ['title.ar', 'info'],
      ['short_description.en', 'info'],
      ['description.ar', 'info'],
      ['cover', 'info'],
      ['cover_title.ar', 'info'],
      ['cover_alt.en', 'info'],
      ['thumbnail', 'info'],
      ['thumbnail_title.ar', 'info'],
      ['thumbnail_alt.en', 'info'],
      ['features.0.title.ar', 'info'],
      ['stats.1.value.ar', 'info'],
      ['sectors.0.image.ar', 'sectors'],
      ['challenges.0.title.ar', 'sectors'],
      ['solution_title.ar', 'sectors'],
      ['solution_description.en', 'sectors'],
      ['solution_image', 'sectors'],
      ['offerings.0.title.ar', 'offer'],
      ['results.0.short_description.ar', 'offer'],
      ['advantages.0.title.ar', 'tools'],
      ['integrations.0.image', 'tools'],
      ['modules.0.title.ar', 'units'],
      ['workflow_steps.0.title.ar', 'identity'],
      ['identity_items.0.title.ar', 'identity'],
      ['reasons.0.title.ar', 'faq'],
      ['faqs.0.question.ar', 'faq'],
      ['slug', 'seo'],
      ['meta_title.ar', 'seo'],
      ['meta_description.en', 'seo'],
      ['meta_keywords.ar.0', 'seo'],
    ])('sends %s to the %s step', (path, id) => {
      expect(productStepIndexForServerPath(path)).toBe(stepIndex(id));
    });

    it('sends reasons to the same step as faqs, not to identity', () => {
      const faq = stepIndex('faq');

      expect(faq).toBeGreaterThanOrEqual(0);
      for (const path of ['reasons', 'reasons.0.title.ar', 'reasons.2.title.en']) {
        expect(productStepIndexForServerPath(path)).toBe(faq);
        expect(productStepIndexForServerPath(path)).not.toBe(stepIndex('identity'));
      }
      expect(productStepIndexForServerPath('reasons.0.title.ar')).toBe(
        productStepIndexForServerPath('faqs.0.question.ar'),
      );
    });

    it.each(['', 'unknown', 'unknown.0.title.ar', 'icon', '.title'])(
      'returns -1 for the unknown path "%s"',
      (path) => {
        expect(productStepIndexForServerPath(path)).toBe(-1);
      },
    );
  });
});
