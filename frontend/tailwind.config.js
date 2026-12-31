/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
    "./layouts/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          green: "#008000",
          "green-dark": "#006400",
          "green-light": "#EAF7EA",
          blue: "#4F7DBB",
          purple: "#76519A",
          orange: "#F15A24",
          yellow: "#E2B936",
        },
        surface: "#FFFFFF",
        canvas: "#F7F8FA",
        borderline: "#E5E7EB",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter Variable", "Inter", "system-ui", "sans-serif"],
        heading: ["var(--font-heading)", "Plus Jakarta Sans Variable", "Plus Jakarta Sans", "Inter Variable", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono Variable", "Consolas", "Monaco", "monospace"],
      },
      boxShadow: {
        subtle: "0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.03)",
        card: "0 4px 6px -1px rgba(0, 0, 0, 0.04), 0 2px 4px -1px rgba(0, 0, 0, 0.02)",
        elevated: "0 10px 15px -3px rgba(0, 0, 0, 0.06), 0 4px 6px -2px rgba(0, 0, 0, 0.03)",
      },
      borderRadius: {
        card: "14px",
        modal: "16px",
      }
    },
  },
  plugins: [],
};
