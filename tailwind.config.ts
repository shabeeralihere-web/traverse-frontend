
import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        traverse: {
          primary: "#166534",
          dark: "#173d32",
          light: "#f7f8f4",
          accent: "#d6a85f",
        },
      },
    },
  },
  plugins: [],
};

export default config;
