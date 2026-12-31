import { clock, nextVideos, parsePlaybackId, parsePlaylist, stepIndex, streamUrl } from '../media';

it('reads title and playback ID pairs, keeping an equals sign in a title', () => {
  expect(parsePlaylist('Harbor=abc123; 1+1=2=def456 ;')).toEqual([
    { title: 'Harbor', playbackId: 'abc123' },
    { title: '1+1=2', playbackId: 'def456' },
  ]);
});

it('leaves out anything that is not a title with a playback ID', () => {
  expect(parsePlaylist(undefined)).toEqual([]);
  expect(parsePlaylist('abc123;=abc;Film=;Film=https://example.com/x')).toEqual([]);
});

it('accepts a bare playback ID only', () => {
  expect(parsePlaybackId(' abc123 ')).toBe('abc123');
  expect(parsePlaybackId('abc?token=x')).toBeNull();
  expect(parsePlaybackId(undefined)).toBeNull();
  expect(streamUrl('abc123')).toBe('https://stream.mux.com/abc123.m3u8');
});

it('lists the videos that follow, wrapping round without the current one', () => {
  expect(nextVideos(5, 3)).toEqual([4, 0, 1]);
  expect(nextVideos(2, 0)).toEqual([1]);
  expect(nextVideos(1, 0)).toEqual([]);
  expect(nextVideos(0, 0)).toEqual([]);
});

it('formats times', () => {
  expect(clock(0)).toBe('0:00');
  expect(clock(65.9)).toBe('1:05');
  expect(clock(3661)).toBe('1:01:01');
  expect(clock(Number.NaN)).toBe('0:00');
});

it('steps through a list, wrapping round both ends', () => {
  expect(stepIndex(4, 3, 1)).toBe(0);
  expect(stepIndex(4, 0, -1)).toBe(3);
  expect(stepIndex(4, 1, 1)).toBe(2);
  expect(stepIndex(4, 1, -5)).toBe(0);
  expect(stepIndex(0, 0, 1)).toBe(0);
});
