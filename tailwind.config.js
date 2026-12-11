/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Палитра NOMAD Fitness: старые окна на zinc-* подхватят её автоматически
        zinc: {
          950: '#0B0C0E', // --bg-canvas
          900: '#14161B', // --bg-surface
          800: '#23262F', // --border-subtle
        },
        nomad: '#FACC15',
      },
    },
  },
  plugins: [],
};
