// Analytics behind an interface: today it logs to the console, later it can send to a real service.
export interface Analytics {
  track(event: string, data?: Record<string, unknown>): void;
}

export class ConsoleAnalytics implements Analytics {
  track(event: string, data?: Record<string, unknown>): void {
    console.info('[analytics]', event, data ?? {});
  }
}
