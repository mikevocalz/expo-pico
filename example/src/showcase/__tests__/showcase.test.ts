import { skipTo, useShowcase } from '../showcase.store';
import { createLookDown, headingOf } from '../viewer';

const initial = useShowcase.getState();
const state = () => useShowcase.getState();
beforeEach(() => useShowcase.setState(initial, true));

it('starts on the selector', () => {
  expect(state().destination).toBe('selector');
});

it('keeps a scene as it was left, and waits for its player again', () => {
  state().open('screen');
  state().setReady();
  state().setScreen({ ...state().screen, width: 1.3 });
  state().setPlayer('screen', { status: 'playing', time: 42 });
  state().open('selector');
  state().open('screen');
  expect(state().ready).toBe(false);
  expect(state().screen.width).toBe(1.3);
  expect(state().players.screen).toMatchObject({ status: 'loading', time: 42 });
});

it('plays another video from the start on the same screen', () => {
  const screen = { ...state().screen, width: 1.3 };
  state().setScreen(screen);
  state().setPlayer('screen', { time: 42, volume: 0.2, wantsPlay: false });
  state().selectVideo(2);
  expect(state().screen).toBe(screen);
  expect(state().players.screen).toMatchObject({ time: 0, volume: 0.2, wantsPlay: true });
});

it('skips within the video', () => {
  const player = { ...state().players.screen, time: 5, duration: 60 };
  expect(skipTo(player, -10)).toBe(0);
  expect(skipTo({ ...player, time: 55 }, 10)).toBe(60);
});

it('shows controls on a look down only after the viewer has looked level', () => {
  const down = [0, -0.8, -0.6];
  const look = createLookDown();
  expect(look.update(down)).toBe(false);
  look.update([0, 0, -1]);
  expect(look.update(down)).toBe(true);
  expect(look.update(down)).toBe(false);
});

it('measures headings to the right as positive', () => {
  expect(headingOf([0, 0, -1])).toBeCloseTo(0);
  expect(headingOf([1, 0, 0])).toBeCloseTo(90);
});

it('starts the other source at its first video, keeping the screen and volume', () => {
  const screen = { ...state().screen, width: 1.4 };
  state().setScreen(screen);
  state().selectVideo(3);
  state().setPlayer('screen', { time: 30, volume: 0.3, wantsPlay: false, status: 'playing' });
  state().setScreenSource('youtube');
  expect(state().screenSource).toBe('youtube');
  expect(state().videoIndex).toBe(0);
  expect(state().screen).toBe(screen);
  expect(state().players.screen).toMatchObject({
    status: 'loading',
    time: 0,
    volume: 0.3,
    wantsPlay: true,
  });
});

it('plays Mux unless the build configures a YouTube playlist', () => {
  expect(initial.screenSource).toBe('mux');
});
