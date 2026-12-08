/**
 * Hifzroom logo assets. All paths are static so Metro can bundle them.
 * Select by the active color scheme; keep contain sizing to preserve the logo.
 */
export const HIFZROOM_LOGOS = {
  light: {
    horizontal: require('./light/hifzroom-logo-horizontal.png'),
    vertical: require('./light/hifzroom-logo-vertical.png'),
  },
  dark: {
    horizontal: require('./dark/hifzroom-logo-horizontal.png'),
    vertical: require('./dark/hifzroom-logo-vertical.png'),
  },
} as const;
