import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./node_modules/@tremor/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Norrvik template palette (same tokens as the marketing site)
        canvas: "#0A0908", card: "#11100E", line: "#26231F", ink: "#ECE6D8", muted: "#8A8478", dim: "#6F6A60", subtle: "#1A1815", signal: "#86B6F0",
        ok: "#8CC6A0", watch: "#E3B36B", stress: "#E88B7E",
        // chart series in the site palette: sky = signal blue (circular money), stone = ink, neutral = dim
        sky: { 300: "#B3D0F5", 400: "#9DC4F3", 500: "#86B6F0", 600: "#6E9FD9" }, stone: { 400: "#E2DCCE", 500: "#D8D2C4", 600: "#B8B1A3" }, neutral: { 400: "#77716A", 500: "#5A554C", 600: "#4A463F" },
        tremor: {
          brand: { faint: "#1A1815", muted: "#26231F", subtle: "#6F6A60", DEFAULT: "#ECE6D8", emphasis: "#FFFDF6", inverted: "#0A0908" },
          background: { muted: "#0A0908", subtle: "#1A1815", DEFAULT: "#11100E", emphasis: "#ECE6D8" },
          border: { DEFAULT: "#26231F" }, ring: { DEFAULT: "#26231F" },
          content: { subtle: "#6F6A60", DEFAULT: "#8A8478", emphasis: "#ECE6D8", strong: "#ECE6D8", inverted: "#0A0908" },
        },
      },
      fontFamily: { sans: ["Inter Tight", "Inter", "system-ui", "sans-serif"], mono: ["JetBrains Mono", "ui-monospace", "monospace"] },
      boxShadow: { "tremor-input": "none", "tremor-card": "none", "tremor-dropdown": "0 8px 24px rgba(0,0,0,0.5)" },
      borderRadius: { none: "0", sm: "0", DEFAULT: "0", md: "0", lg: "0", xl: "0", "tremor-small": "0", "tremor-default": "0", "tremor-full": "9999px" },
      fontSize: { "tremor-label": ["0.72rem", { lineHeight: "1rem" }], "tremor-default": ["0.8rem", { lineHeight: "1.2rem" }],
        "tremor-title": ["0.95rem", { lineHeight: "1.4rem" }], "tremor-metric": ["1.6rem", { lineHeight: "2rem" }] },
    },
  },
  safelist: [{ pattern: /^(bg|text|fill|stroke|border)-(zinc|emerald|amber|red|sky|violet|rose|slate|stone|neutral)-(50|100|200|300|400|500|600|700|800|900)$/, variants: ["hover", "ui-selected"] }],
  plugins: [],
};
export default config;
