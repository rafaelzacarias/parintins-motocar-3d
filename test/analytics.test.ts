import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnalytics } from '../src/app/analytics';
import { DEFAULTS } from '../src/app/settings';
import { Game } from '../src/game/game';
import { makeWorld } from './stubs';

const sdk = vi.hoisted(() => ({
  init: vi.fn(), capture: vi.fn(), opt_out_capturing: vi.fn(), opt_in_capturing: vi.fn(),
}));
vi.mock('posthog-js/dist/module.slim.no-external', () => ({ default: sdk }));

describe('shared PostHog project', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test');
    vi.stubEnv('VITE_POSTHOG_ENABLE_DEV', 'true');
    vi.stubGlobal('location', { hostname: 'localhost', search: '' });
    vi.stubGlobal('window', {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('keeps local, unconfigured, opted-out and Do Not Track sessions out of the project', async () => {
    vi.stubEnv('VITE_POSTHOG_ENABLE_DEV', 'false');
    createAnalytics(DEFAULTS, 'low').capture('game_loaded');
    vi.stubEnv('VITE_POSTHOG_ENABLE_DEV', 'true');
    createAnalytics({ ...DEFAULTS, analytics: false }, 'low').capture('game_loaded');
    vi.stubEnv('VITE_POSTHOG_KEY', '');
    createAnalytics(DEFAULTS, 'low').capture('game_loaded');
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test');
    vi.stubGlobal('navigator', { doNotTrack: '1' });
    createAnalytics(DEFAULTS, 'low').capture('game_loaded');
    await vi.dynamicImportSettled();
    expect(sdk.init).not.toHaveBeenCalled();
  });

  it('tags the first events, drops pending events on opt-out and allows re-enabling', async () => {
    const a = createAnalytics(DEFAULTS, 'medium');
    a.capture('game_loaded');
    a.update({ ...DEFAULTS, analytics: false });
    await vi.dynamicImportSettled();
    expect(sdk.capture).not.toHaveBeenCalled();
    a.update(DEFAULTS);
    a.capture('sister_game_clicked', { destination_game: 'bumbarush' });
    await vi.dynamicImportSettled();
    expect(sdk.capture).toHaveBeenCalledWith('sister_game_clicked', expect.objectContaining({ game: 'motocar', destination_game: 'bumbarush' }));
    const config = sdk.init.mock.calls[0][1];
    expect(config.before_send({ properties: {} }).properties).toMatchObject({ game: 'motocar', $geoip_disable: true });
    a.update({ ...DEFAULTS, analytics: false });
    a.capture('game_started');
    expect(config.before_send({ properties: {} })).toBeNull();
    expect(sdk.capture).toHaveBeenCalledTimes(1);
    expect(sdk.opt_out_capturing).toHaveBeenCalledOnce();
  });

  it('tracks accepted jobs rather than offers and counts abandonment separately from failure', async () => {
    const track = vi.fn(), game = new Game(await makeWorld(), track);
    game.toTitle();
    expect(track).not.toHaveBeenCalled();
    game.newGame('caprichoso', undefined, 0, 'hard');
    for (let i = 0; i < 12; i++) await Promise.resolve();
    game.abandonJob();
    expect(track.mock.calls.map(([event]) => event)).toEqual(['boi_selected', 'game_started', 'job_started', 'job_abandoned']);
    expect(track.mock.calls[2][1]).toMatchObject({ side: 'caprichoso', difficulty: 'hard', story_id: 'pedal1', vehicle: 'tricycle' });
    game.toTitle();
    game.continueGame(0);
    expect(track).toHaveBeenCalledWith('game_started', expect.objectContaining({ start_type: 'continue', difficulty: 'hard' }));
    expect(track.mock.calls.filter(([event]) => event === 'boi_selected')).toHaveLength(1);
  });
});
