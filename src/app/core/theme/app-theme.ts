import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

export const AppTheme = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#edf5fb',
      100: '#d6e8f7',
      200: '#b0d3f0',
      300: '#82bae7',
      400: '#4e9ddd',
      500: '#1c81d3',
      600: '#1670b8',
      700: '#125f9c',
      800: '#104b7a',
      900: '#0c3659',
      950: '#072237',
    },
    formField: {
      borderRadius: '12px',
      paddingX: '0.875rem',
      paddingY: '0.75rem',
    },
  },
  components: {
    button: {
      root: {
        paddingY: '0.65rem',
        label: {
          fontWeight: '700',
        },
      },
    },
    dialog: {
      root: {
        borderRadius: '18px',
      },
    },
  },
});
