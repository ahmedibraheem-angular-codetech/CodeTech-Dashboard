import { canDownloadProjectImage, downloadProjectImage } from './project-image-download';

describe('project-image-download', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('only offers downloads for real image URLs', () => {
    expect(canDownloadProjectImage({ imageName: 'a', imageUrl: '/a.png', imageUuid: null })).toBe(
      true,
    );
    expect(
      canDownloadProjectImage({ imageName: 'a', imageUrl: 'icon:pi-code', imageUuid: null }),
    ).toBe(false);
    expect(canDownloadProjectImage({ imageName: '', imageUrl: '', imageUuid: null })).toBe(false);
    expect(canDownloadProjectImage(null)).toBe(false);
  });

  it('uses the server download link without fetching the file', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await downloadProjectImage({
      imageName: 'cover.png',
      imageUrl: 'https://cdn.test/cover.png',
      imageUuid: 'm-1',
      downloadUrl: 'https://cdn.test/download/m-1',
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.href).toBe('https://cdn.test/download/m-1');
    expect(link.download).toBe('cover.png');
    expect(document.body.contains(link)).toBe(false);
  });

  it('downloads the file itself when there is no download link', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        blob: () => Promise.resolve(new Blob(['x'], { type: 'image/png' })),
      }),
    );
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-1');
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await downloadProjectImage({ imageName: 'a.png', imageUrl: '/a.png', imageUuid: null });

    expect(create).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).href).toBe('blob:local-1');
  });

  it('rejects when the file cannot be fetched', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    await expect(
      downloadProjectImage({ imageName: 'a.png', imageUrl: '/a.png', imageUuid: null }),
    ).rejects.toThrow();
  });

  it('rejects icon placeholders', async () => {
    await expect(
      downloadProjectImage({ imageName: 'i', imageUrl: 'icon:pi-code', imageUuid: null }),
    ).rejects.toThrow();
  });
});
