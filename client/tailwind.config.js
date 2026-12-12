/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0D0E10',
        surface: '#141619',
        'surface-hover': '#1B1E23',
        grid: '#262A30',
        ink: '#F2F4F7',
        muted: '#949BA6',
        cobalt: '#3B6FD8',
        sage: '#3E9B6F',
        ochre: '#D99B26',
        vermilion: '#D14343',
      },
      fontFamily: {
        sans: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        sharp: '2px',
      },
    },
  },
  plugins: [],
};
