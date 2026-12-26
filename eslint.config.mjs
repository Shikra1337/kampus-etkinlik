import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const TESTE_AIT = "Test yardımcıları yalnızca tests/ içinde kullanılır.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Test oturumu açan kod uygulamaya giremez (SPEC.md, 1.3).
    files: ["**/*.{js,mjs,jsx,ts,mts,tsx}"],
    ignores: ["tests/**", "playwright.config.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "better-auth/plugins", importNames: ["testUtils"], message: TESTE_AIT }],
          patterns: [
            { group: ["**/tests/**", "better-auth/test", "better-auth/plugins/test-utils"], message: TESTE_AIT },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "ImportExpression[source.value=/(^|\\u002F)tests\\u002F/]", message: TESTE_AIT },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "test-results/**",
  ]),
]);

export default eslintConfig;
