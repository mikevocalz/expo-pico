import { applyPanelSize } from '../plugin/src/withPicoVRActivity';
import { buildPicoManifest } from '../plugin/src/withPicoAndroidManifest';
import { resolveOptions } from './support/picoOptions';

const FIELDS = ['defaultWidth', 'defaultHeight', 'minWidth', 'minHeight'] as const;

function panelLayout(options: Parameters<typeof resolveOptions>[0]) {
  const manifest = applyPanelSize({ manifest: { $: {} } } as never, resolveOptions(options));
  const activity = manifest.manifest.application?.[0].activity?.[0] as
    { layout?: { $: Record<string, string> }[] } | undefined;
  return activity?.layout?.[0].$;
}

describe('panel dimensions', () => {
  it('writes all four onto MainActivity', () => {
    expect(
      panelLayout({
        defaultWidth: '1280dp',
        defaultHeight: '800dp',
        minWidth: '600dp',
        minHeight: '360.5dp',
      })
    ).toEqual({
      'android:defaultWidth': '1280dp',
      'android:defaultHeight': '800dp',
      'android:minWidth': '600dp',
      'android:minHeight': '360.5dp',
    });
  });

  it('writes a minimum on its own', () => {
    expect(panelLayout({ minWidth: '600dp' })).toEqual({ 'android:minWidth': '600dp' });
  });

  it('writes nothing when unset or blank', () => {
    expect(panelLayout({ defaultWidth: ' ', minHeight: '' })).toBeUndefined();
  });

  it.each(FIELDS)('rejects a bad %s by name', (field) => {
    for (const value of ['600', '600px', '0dp', '-5dp', 'wide', 600]) {
      expect(() => resolveOptions({ [field]: value } as never)).toThrow(
        new RegExp(`${field} must be a positive dp dimension`)
      );
    }
  });
});

describe('allowBackup', () => {
  it.each([
    [undefined, 'false'],
    [false, 'false'],
    [true, 'true'],
  ])('%s writes %s', (allowBackup, expected) => {
    const application = buildPicoManifest(resolveOptions({ allowBackup })).manifest
      .application?.[0] as { $: Record<string, string> };
    expect(application.$['android:allowBackup']).toBe(expected);
    expect(application.$['tools:replace']).toBe('android:allowBackup');
  });
});
