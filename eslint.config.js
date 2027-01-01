import js from "@eslint/js";

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        document: "readonly",
        window: "readonly",
        console: "readonly",
        HTMLElement: "readonly",
        CustomEvent: "readonly",
        MouseEvent: "readonly",
        MutationObserver: "readonly",
        getComputedStyle: "readonly",
        customElements: "readonly",
        fetch: "readonly",
        AbortSignal: "readonly",
        process: "readonly",
        queueMicrotask: "readonly",
        setTimeout: "readonly",
        performance: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
      },
    },
  },
  {
    ignores: ["**/*.min.js", "**/node_modules/", "**/coverage/", "**/dist/"],
  },
];
