import type { FileObject } from './api.model';

export function previewOf(file: FileObject | null | undefined): string {
  const preview = typeof file?.preview_url === 'string' ? file.preview_url.trim() : '';
  return preview || file?.url || '';
}
