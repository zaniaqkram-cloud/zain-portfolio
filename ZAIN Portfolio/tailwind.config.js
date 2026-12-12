/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    // Standalone `velaris-hero` demo project lives inside src/; never scan its
    // dependencies or build output.
    "!./src/components/velaris-hero/node_modules/**",
    "!./src/components/velaris-hero/dist/**",
  ],
  theme: {
    extend: {
      fontFamily: {
        body: ["'Inter'", "sans-serif"],
        display: ["'Instrument Serif'", "serif"],
      },
      colors: {
        bg: "hsl(var(--bg))",
        surface: "hsl(var(--surface))",
        "text-primary": "hsl(var(--text))",
        muted: "hsl(var(--muted))",
        stroke: "hsl(var(--stroke))",
        red: {
          50: "rgb(var(--red-50-rgb) / <alpha-value>)",
          100: "rgb(var(--red-100-rgb) / <alpha-value>)",
          200: "rgb(var(--red-200-rgb) / <alpha-value>)",
          300: "rgb(var(--red-300-rgb) / <alpha-value>)",
          400: "rgb(var(--red-400-rgb) / <alpha-value>)",
          500: "rgb(var(--red-500-rgb) / <alpha-value>)",
          600: "rgb(var(--red-600-rgb) / <alpha-value>)",
          700: "rgb(var(--red-700-rgb) / <alpha-value>)",
          800: "rgb(var(--red-800-rgb) / <alpha-value>)",
          900: "rgb(var(--red-900-rgb) / <alpha-value>)",
        },
        orange: {
          50: "rgb(var(--orange-50-rgb) / <alpha-value>)",
          100: "rgb(var(--orange-100-rgb) / <alpha-value>)",
          200: "rgb(var(--orange-200-rgb) / <alpha-value>)",
          300: "rgb(var(--orange-300-rgb) / <alpha-value>)",
          400: "rgb(var(--orange-400-rgb) / <alpha-value>)",
          500: "rgb(var(--orange-500-rgb) / <alpha-value>)",
          600: "rgb(var(--orange-600-rgb) / <alpha-value>)",
          700: "rgb(var(--orange-700-rgb) / <alpha-value>)",
          800: "rgb(var(--orange-800-rgb) / <alpha-value>)",
          900: "rgb(var(--orange-900-rgb) / <alpha-value>)",
        },
        grey: {
          50: "rgb(var(--grey-50-rgb) / <alpha-value>)",
          100: "rgb(var(--grey-100-rgb) / <alpha-value>)",
          200: "rgb(var(--grey-200-rgb) / <alpha-value>)",
          300: "rgb(var(--grey-300-rgb) / <alpha-value>)",
          400: "rgb(var(--grey-400-rgb) / <alpha-value>)",
          500: "rgb(var(--grey-500-rgb) / <alpha-value>)",
          600: "rgb(var(--grey-600-rgb) / <alpha-value>)",
          700: "rgb(var(--grey-700-rgb) / <alpha-value>)",
          800: "rgb(var(--grey-800-rgb) / <alpha-value>)",
          900: "rgb(var(--grey-900-rgb) / <alpha-value>)",
        },
      },
      animation: {
        "scroll-down": "scroll-down 1.5s ease-in-out infinite",
        "role-fade-in": "role-fade-in 0.4s ease-out",
        "gradient-shift": "gradient-shift 6s ease infinite",
        "shard-drift": "shard-drift 22s ease-in-out infinite alternate",
      },
      keyframes: {
        "shard-drift": {
          "0%": { transform: "translate3d(0, 0, 0) rotate(0deg)" },
          "100%": { transform: "translate3d(0, -18px, 0) rotate(0.35deg)" },
        },
        "scroll-down": {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(200%)" },
        },
        "role-fade-in": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "gradient-shift": {
          "0%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
