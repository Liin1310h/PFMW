const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      // Ba màu: tím mực (primary), trắng xám (nền và chữ), đỏ son (danger).
      // Giá trị sáng/tối khai báo trong src/index.css, component không cần dark:.
      colors: {
        paper: token("paper"),
        surface: token("surface"),
        subtle: token("subtle"),
        line: token("line"),
        ink: token("ink"),
        muted: token("muted"),
        primary: {
          DEFAULT: token("primary"),
          strong: token("primary-strong"),
          soft: token("primary-soft"),
        },
        "on-primary": token("on-primary"),
        danger: { DEFAULT: token("danger"), soft: token("danger-soft") },
        scrim: "rgb(20 17 32 / 0.5)",
      },
      fontFamily: { sans: ['"Lexend Variable"', "system-ui", "sans-serif"] },
      boxShadow: { overlay: "0 16px 40px -12px rgb(20 17 32 / 0.28)" },
    },
  },
  plugins: [],
};
