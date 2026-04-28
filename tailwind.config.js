/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./claude-ide.html",
    "./public/*.html",
    "../claude-ide.html",
  ],
  safelist: [],
  theme: {
    extend: {},
  },
  plugins: [],
  corePlugins: {
    preflight: true,
  },
}
