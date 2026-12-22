// The current marketplace and its sponsors are fixtures. Keep them in local
// development only until the corresponding production rows are retired.
export const SHOW_DEMO_CONTENT = __DEV__;

// A preview may include the self-contained tutorial without enabling seed data.
export const SHOW_RESCUE_TOUR = __DEV__ || process.env.EXPO_PUBLIC_RESCUE_TOUR === 'true';
