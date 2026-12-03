/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./frontend/**/*.{html,js}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EEF2FB", 100: "#DCE4F7", 200: "#B9C9EF", 300: "#8FA7E3", 400: "#5F7FD3",
          500: "#3A5FC2", 600: "#2B4BA6", 700: "#233D88", 800: "#1E3370", 900: "#1B2C5C",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
