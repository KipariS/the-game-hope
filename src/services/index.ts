import { ConsoleAnalytics, type Analytics } from './analytics';
import { LocalStorageSave, type SaveService } from './save';

/** One place where concrete services are chosen. Swap implementations here, not in scenes. */
export const services: { analytics: Analytics; save: SaveService } = {
  analytics: new ConsoleAnalytics(),
  save: new LocalStorageSave(),
};
