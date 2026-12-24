import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    rules: {
      "no-nested-ternary": "error",
      "prefer-const": "error",
      eqeqeq: "error",
    },
  },
];
