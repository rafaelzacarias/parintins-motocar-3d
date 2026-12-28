import type { PostHog } from 'posthog-js/dist/module.slim.no-external';
import { version } from '../../package.json';
import type { Quality } from '../core/contracts';
import type { Track } from '../game/ports';
import type { Settings } from '../game/types';

/** Optional, manual events only. Nothing in the driving loop waits for the SDK or the network. */
export function createAnalytics(settings: Settings, quality: Quality) {
  const key = import.meta.env.VITE_POSTHOG_KEY?.trim();
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const allowed = (import.meta.env.PROD && !local) || import.meta.env.VITE_POSTHOG_ENABLE_DEV === 'true';
  const configured = allowed && key?.startsWith('phc_') && !new URLSearchParams(location.search).has('dev') && navigator.doNotTrack !== '1';
  let enabled = settings.analytics;
  let generation = 0;
  let client: PostHog | undefined;
  let loading: Promise<void> | undefined;

  function init() {
    return loading ??= import('posthog-js/dist/module.slim.no-external').then(({ default: sdk }) => {
      if (!enabled) return;
      sdk.init(key, {
        api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
        defaults: '2026-05-30',
        persistence: 'localStorage',
        person_profiles: 'never',
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_performance: false,
        capture_exceptions: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        respect_dnt: true,
        before_send: (event) => {
          if (!enabled) return null;
          event.properties.game = 'motocar';
          event.properties.$geoip_disable = true;
          return event;
        },
      });
      client = sdk;
    }).finally(() => { loading = undefined; });
  }

  const capture: Track = (event, properties) => {
    if (!configured || !enabled) return;
    let gamepad = false;
    try { gamepad = !!navigator.getGamepads?.().some((p) => p?.connected); } catch { /* Restricted iframe. */ }
    const payload = {
      language: settings.lang, quality_tier: quality, quality_preference: settings.quality,
      install_mode: window.matchMedia?.('(display-mode: standalone)').matches ? 'standalone' : 'browser',
      input_mode: gamepad ? 'gamepad' : window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keyboard',
      app_version: version, build_id: import.meta.env.VITE_BUILD_ID,
      ...properties, game: 'motocar',
    };
    const pending = generation;
    void (client ? Promise.resolve() : init()).then(() => {
      if (enabled && pending === generation) client?.capture(event, payload);
    }).catch(() => { /* Analytics must never interrupt play. */ });
  };

  function update(next: Settings) {
    const changed = settings.lang !== next.lang;
    settings = next;
    if (configured && enabled !== next.analytics) {
      generation++;
      enabled = next.analytics;
      if (!enabled) {
        try { client?.opt_out_capturing(); } catch { /* The local preference still blocks events. */ }
      } else {
        void (client ? Promise.resolve() : init()).then(() => {
          if (enabled) client?.opt_in_capturing();
        }).catch(() => {});
      }
    }
    if (changed) capture('language_changed');
  }
  return { capture, update };
}
