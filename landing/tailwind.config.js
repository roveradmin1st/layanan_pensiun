/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        display: ["Manrope", "Inter", "system-ui", "sans-serif"]
      },
      colors: {
        brand: {
          purple: "#351080",
          royal: "#290C66",
          green: "#046C4E",
          orange: "#F28A19",
          navy: "#152038",
          surface: "#F7F5F0",
          stone: "#EFECE4",
          dawn: "#FBF2DF",
          brass: "#B68938",
          brassText: "#8C621C"
        }
      }
    }
  },
  plugins: []
};
