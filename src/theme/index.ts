export const colors = {
  background: '#07110D',
  surface: '#102019',
  surfaceStrong: '#183126',
  emerald: '#30D98B',
  emeraldDark: '#128254',
  gold: '#D4AF5D',
  text: '#F3FFF8',
  textMuted: '#A7BDB1',
  danger: '#FF6B76',
  warning: '#F3C969',
  border: 'rgba(137,255,198,0.18)',
} as const;

export const spacing = { xs: 6, sm: 10, md: 16, lg: 24, xl: 34, xxl: 48 } as const;
export const radii = { sm: 12, md: 20, lg: 28, pill: 999 } as const;

export const authTheme = {
  background: '#0B1110',
  backgroundEnd: '#101C17',
  surface: '#141E1A',
  field: '#0D1512',
  border: '#34483E',
  text: '#F2F6F3',
  muted: '#B0C2B7',
  emerald: '#34D399',
  emeraldDark: '#16734F',
  mint: '#BBF7DA',
  gold: '#D4BD88',
  danger: '#FFA6AE',
  success: '#BBF7DA',
  radius: 22,
  fieldRadius: 14,
  heading: 36,
  body: 16,
  label: 14,
  controlHeight: 56,
  motionMs: 360,
} as const;

export type AppThemeMode = 'light' | 'dark';
export function palette(mode: AppThemeMode) {
  return mode === 'light'
    ? { ...colors, background: '#F5F8F4', surface: '#FFFFFF', surfaceStrong: '#E7F0E9', emerald: '#087B52', emeraldDark: '#086642', gold: '#73510F', text: '#14271E', textMuted: '#40584C', danger: '#A5232D', warning: '#73510F', border: '#C8D8CD' }
    : colors;
}
export function authPalette(mode: AppThemeMode) {
  return mode === 'light'
    ? { ...authTheme, background: '#F5F8F4', backgroundEnd: '#EAF2EC', surface: '#FFFFFF', field: '#FFFFFF', border: '#9EB6A6', text: '#14271E', muted: '#40584C', emerald: '#087B52', emeraldDark: '#086642', mint: '#075E3B', gold: '#73510F', danger: '#A5232D', success: '#075E3B' }
    : authTheme;
}
