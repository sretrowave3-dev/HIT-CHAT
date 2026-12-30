import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        bungee: ['var(--font-bungee)', '"Bungee"', 'sans-serif'],
        yatra: ['var(--font-yatra)', '"Yatra One"', 'cursive', 'sans-serif'],
        mono: ['var(--font-space-mono)', '"Space Mono"', 'monospace'],
        body: ['var(--font-mukta)', '"Mukta"', 'sans-serif'],
      },
      colors: {
        poster: {
          red: '#D7191F',
          deepred: '#8E0E12',
          mustard: '#F2A33A',
          yellow: '#F7D63C',
          green: '#2E8B3D',
          cream: '#F6EACB',
          ink: '#2A0A08',
          cobalt: '#2457E0',
          paper: '#FFFDF8',
        },
      },
      boxShadow: {
        hard: '3px 3px 0px #2A0A08',
        'hard-sm': '2px 2px 0px #2A0A08',
        'hard-lg': '5px 5px 0px #2A0A08',
        'hard-xl': '7px 7px 0px #2A0A08',
      },
      borderWidth: {
        '2': '2px',
        '3': '3px',
      },
      borderRadius: {
        'asym-lg': '28px 6px 28px 6px',
        'asym-md': '20px 6px 20px 6px',
        'asym-sm': '12px 4px 12px 4px',
        'bubble-me': '24px 6px 24px 24px',
        'bubble-peer': '6px 24px 24px 24px',
      },
    },
  },
  plugins: [],
};

export default config;
