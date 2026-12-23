import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["js/vendor/**"] },
  js.configs.recommended,
  {
    languageOptions: { sourceType: "module", globals: globals.browser },
    rules: {
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-var": "error",
      "prefer-const": "error",
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    files: ["tests/**", "eslint.config.js", "playwright.config.js"],
    languageOptions: { globals: globals.node },
  },
];
