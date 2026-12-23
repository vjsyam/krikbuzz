/** @type {import('tailwindcss').Config} */
const config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        stadium: {
          bg: "#080d14",
          surface: "#0f1723",
          elevated: "#141f2e",
          border: "#1e2d40",
          muted: "#8ea2bc",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
