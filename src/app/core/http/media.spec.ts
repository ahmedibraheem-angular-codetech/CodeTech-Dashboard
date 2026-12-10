import { previewOf } from './media';
import type { FileObject } from './api.model';

function file(overrides: Partial<FileObject>): FileObject {
  return {
    uuid: 'uuid-1',
    name: 'cover',
    file_name: 'cover.jpg',
    mime_type: 'image/jpeg',
    size: 100,
    url: 'https://cdn.test/storage/uuid-1/cover.jpg',
    download_url: 'https://cdn.test/download/uuid-1',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('previewOf', () => {
  it('returns the preview conversion when the API provides one', () => {
    const preview = 'https://cdn.test/storage/uuid-1/conversions/cover-webp-480.webp';
    expect(previewOf(file({ preview_url: preview }))).toBe(preview);
  });

  it('falls back to the original url when preview_url is missing', () => {
    expect(previewOf(file({}))).toBe('https://cdn.test/storage/uuid-1/cover.jpg');
  });

  it('falls back to the original url when preview_url is blank', () => {
    expect(previewOf(file({ preview_url: '   ' }))).toBe('https://cdn.test/storage/uuid-1/cover.jpg');
  });

  it('returns an empty string when there is no file', () => {
    expect(previewOf(null)).toBe('');
    expect(previewOf(undefined)).toBe('');
  });
});
