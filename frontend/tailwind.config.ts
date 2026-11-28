import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./node_modules/@tremor/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#FAFAFA", card: "#FFFFFF", line: "#E4E4E7", ink: "#09090B", muted: "#71717A", subtle: "#F4F4F5",
        ok: "#047857", watch: "#B45309", stress: "#B91C1C",
        tremor: {
          brand: { faint: "#F4F4F5", muted: "#E4E4E7", subtle: "#A1A1AA", DEFAULT: "#18181B", emphasis: "#09090B", inverted: "#FFFFFF" },
          background: { muted: "#FAFAFA", subtle: "#F4F4F5", DEFAULT: "#FFFFFF", emphasis: "#3F3F46" },
          border: { DEFAULT: "#E4E4E7" }, ring: { DEFAULT: "#E4E4E7" },
          content: { subtle: "#A1A1AA", DEFAULT: "#71717A", emphasis: "#3F3F46", strong: "#09090B", inverted: "#FFFFFF" },
        },
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"], mono: ["JetBrains Mono", "ui-monospace", "monospace"] },
      boxShadow: { "tremor-input": "none", "tremor-card": "none", "tremor-dropdown": "0 4px 12px rgba(0,0,0,0.06)" },
      borderRadius: { "tremor-small": "4px", "tremor-default": "6px", "tremor-full": "9999px" },
      fontSize: { "tremor-label": ["0.72rem", { lineHeight: "1rem" }], "tremor-default": ["0.8rem", { lineHeight: "1.2rem" }],
        "tremor-title": ["0.95rem", { lineHeight: "1.4rem" }], "tremor-metric": ["1.6rem", { lineHeight: "2rem" }] },
    },
  },
  safelist: [{ pattern: /^(bg|text|fill|stroke|border)-(zinc|emerald|amber|red|sky|violet|rose|slate)-(50|100|200|300|400|500|600|700|800|900)$/, variants: ["hover", "ui-selected"] }],
  plugins: [],
};
export default config;
