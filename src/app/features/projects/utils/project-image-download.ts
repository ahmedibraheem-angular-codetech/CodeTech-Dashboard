import type { ProjectImage } from '../models/project.model';

export function canDownloadProjectImage(image: ProjectImage | null | undefined): boolean {
  const url = image?.imageUrl ?? '';
  return url.length > 0 && !url.startsWith('icon:');
}

/** Saves an image through the server download link, or the file itself when there is none. */
export async function downloadProjectImage(image: ProjectImage): Promise<void> {
  if (!canDownloadProjectImage(image)) {
    throw new Error('Nothing to download');
  }
  const name = image.imageName || 'image';
  if (image.downloadUrl) {
    clickLink(image.downloadUrl, name);
    return;
  }
  const response = await fetch(image.imageUrl);
  if (!response.ok) {
    throw new Error(`Download failed with ${response.status}`);
  }
  const href = URL.createObjectURL(await response.blob());
  try {
    clickLink(href, name);
  } finally {
    setTimeout(() => URL.revokeObjectURL(href));
  }
}

function clickLink(href: string, name: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
}
