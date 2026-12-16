import { vars } from 'nativewind';

// Raw color values - update these and they sync everywhere
export const colors = {
  // EstateOS: the website's greens (globals.css --primary #087563 / #6ED4BA) on the app's iOS
  // surfaces (src/theme/tokens.ts). Space-separated RGB, as NativeWind's vars() expects.
  light: {
    '--primary': '8 117 99',
    '--primary-foreground': '255 255 255',
    '--card': '255 255 255',
    '--secondary': '233 243 239',
    '--secondary-foreground': '8 117 99',
    '--background': '242 242 247',
    '--popover': '255 255 255',
    '--popover-foreground': '0 0 0',
    '--muted': '229 229 234',
    '--muted-foreground': '108 108 112',
    '--destructive': '215 0 21',
    '--foreground': '0 0 0',
    '--border': '198 198 200',
    '--input': '229 229 234',
    '--ring': '8 117 99',
    '--accent': '233 243 239',
    '--accent-foreground': '8 117 99',
  },
  dark: {
    '--primary': '110 212 186',
    '--primary-foreground': '13 48 41',
    '--card': '28 28 30',
    '--secondary': '33 60 55',
    '--secondary-foreground': '110 212 186',
    '--background': '0 0 0',
    '--popover': '28 28 30',
    '--popover-foreground': '255 255 255',
    '--muted': '44 44 46',
    '--muted-foreground': '152 152 159',
    '--destructive': '255 69 58',
    '--foreground': '255 255 255',
    '--border': '56 56 58',
    '--input': '58 58 60',
    '--accent': '33 60 55',
    '--accent-foreground': '110 212 186',
    '--ring': '110 212 186',
  },
};

// Config for nativewind vars() - used by provider
export const config = {
  light: vars(colors.light),
  dark: vars(colors.dark),
};
