import {defineConfig} from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  {
    rules: {
      "@next/next/no-html-link-for-pages": "off",
      "@next/next/no-img-element": "off",
      "@next/next/no-document-import-in-page": "off",
      "@next/next/no-head-import-in-document": "off",
      "@next/next/no-head-element": "off",
      "@next/next/no-duplicate-head": "off",
      "@next/next/no-page-custom-font": "off",
      "@next/next/no-before-interactive-script-outside-document": "off",
      "@next/next/no-styled-jsx-in-document": "off",
      "@next/next/no-typos": "off",
      "react/no-unescaped-entities": "off"
    },
  },
]);
