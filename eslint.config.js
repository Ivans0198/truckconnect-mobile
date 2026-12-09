// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const prettierConfig = require("eslint-config-prettier");

// Archivos que corren solo en desarrollo o en tests: pueden importar
// devDependencies. El código de la app (app/, src/) no.
const DEV_ONLY_FILES = [
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/__tests__/**",
  "jest.setup.ts",
  "tests/**",
  "src/test/**",
  // Mocks de desarrollo: index.js los carga solo detrás de __DEV__ y Metro
  // los quita del bundle de producción.
  "src/mocks/**",
  "*.config.js",
  "*.config.ts",
];

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    // .claude/worktrees/ tiene un checkout completo por ticket: sin esto el
    // lint reportaría el repo entero una vez por worktree.
    ignores: [
      "node_modules/**",
      "dist/**",
      "android/**",
      "ios/**",
      ".expo/**",
      ".claude/**",
      ".factory/**",
      "docs/**",
      "src/api/schema.d.ts",
      "expo-env.d.ts",
    ],
  },
  {
    rules: {
      // Una dependencia que llega transitivamente funciona hasta que su dueño
      // la quita. Todo import tiene que estar declarado en package.json.
      "import/no-extraneous-dependencies": [
        "error",
        {
          devDependencies: DEV_ONLY_FILES,
          optionalDependencies: false,
          peerDependencies: false,
        },
      ],
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
  {
    // Los componentes leen roles (colors, semantic…), no la paleta: solo
    // src/theme/ la lee.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["src/theme/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.name='palette']",
          message:
            "Lee un rol de @/theme/tokens (colors, semantic, radius…), no palette: solo src/theme/ la usa.",
        },
      ],
    },
  },
  {
    // El tope de letra del 130% vive en @/ui/text: importar Text o TextInput
    // de react-native se lo salta.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["src/ui/text.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react-native",
              importNames: ["Text", "TextInput"],
              message:
                "Importa Text y TextInput de @/ui/text: ahí está el tope de letra del 130%.",
            },
          ],
        },
      ],
    },
  },
  {
    // Todo pedido al back pasa por el cliente generado (src/api/client.ts).
    // Las excepciones están nombradas en docs/api-audit.md.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: [
      "src/api/client.ts",
      "src/uploads/presigned-upload.ts",
      "src/uploads/pick-file.web.ts",
      "src/uploads/read-file.web.ts",
      "src/pod/pod-files.web.ts",
      "src/incidents/incident-files.web.ts",
    ],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message:
            "Pide al back con el cliente generado (@/api/client). Las únicas excepciones están en docs/api-audit.md.",
        },
      ],
    },
  },
]);
