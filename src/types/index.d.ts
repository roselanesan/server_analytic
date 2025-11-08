import type { AnalyticsManager } from '../lib/analytics';

declare module '@sapphire/framework' {
  interface Preconditions {
    OwnerOnly: never;
  }
}

declare module '@sapphire/pieces' {
  interface Container {
    analytics: AnalyticsManager;
  }
}

export default undefined;