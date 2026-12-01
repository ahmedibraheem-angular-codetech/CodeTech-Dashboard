import { mapProductDetail, mapProductListItem } from './product.mapper';

const base = {
  id: 7,
  title: { ar: 'منتج', en: 'Product' },
  description: { ar: 'وصف', en: 'Desc' },
  short_description: { ar: null, en: null },
  cover: null,
  thumbnail: null,
  features: [],
  status: 'draft',
  slug: 'product',
  sort_order: 1,
  created_at: '2026-11-01T00:00:00.000000Z',
  updated_at: '2026-11-01T00:00:00.000000Z',
};

describe('product.mapper code fallback', () => {
  it('keeps the code sent by the backend', () => {
    expect(mapProductListItem({ ...base, code: 'PRD-00007' } as never).code).toBe('PRD-00007');
  });

  it('falls back to the Figma format Pro-00000 when the backend sends no code', () => {
    expect(mapProductListItem({ ...base, code: '' } as never).code).toBe('Pro-00007');
    expect(mapProductDetail({ ...base, code: '' } as never).code).toBe('Pro-00007');
  });
});
