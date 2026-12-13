import { ConsoleAnalytics, type Analytics } from './analytics';
import { createSaveGame, type SaveGame } from './save';
import { SettingsStore } from './settings';

/** One place where concrete services are chosen. Swap implementations here, not in scenes. */
export const services: { analytics: Analytics; save: SaveGame; settings: SettingsStore } = {
  analytics: new ConsoleAnalytics(),
  save: createSaveGame(),
  settings: new SettingsStore(),
};
