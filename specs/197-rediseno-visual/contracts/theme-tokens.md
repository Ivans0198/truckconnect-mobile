# Contract: tokens del tema

Lo que un componente puede importar de `src/theme/tokens.ts` después de E8.
Es la interfaz entre la base común y las historias: una historia que necesita
un color o un radio que no está aquí lo pide en su PR, no lo inventa.

## Exportados

| Export | Forma | Cambia en E8 |
| --- | --- | --- |
| `colors` | `primary`, `primaryPressed`, `primaryTint`, `background`, `surface`, `surfaceMuted`, `border`, `text`, `textMuted`, `onPrimary` | Valores nuevos; suma `primaryTint` y `surfaceMuted` |
| `semantic` | `success`, `warning`, `danger`, `info`, cada uno con `background`, `accent`, `text`; `warning` suma `backgroundSoft` y `action` | Valores nuevos; `warning` suma dos campos |
| `SemanticTone` | `keyof typeof semantic` | No |
| `brandGradient` | arreglo de colores para `LinearGradient` | Verdes |
| `loginOverlay`, `scrim`, `cameraColors` | como hoy | Solo valores, sin el azul anterior |
| `radius` | `md`, `lg`, `xl`, `chip`, `card`, `hero`, `full` | Suma `chip`, `card`, `hero` |
| `shadow` | `card` | Nuevo |
| `spacing`, `fontFamily`, `fontSize`, `TOUCH_TARGET_MIN`, `MAX_FONT_SCALE` | como hoy | No |

## No exportado para componentes

- `palette`: sigue exportado para `src/theme/` y sus tests, pero la regla de
  ESLint falla si un archivo fuera de `src/theme/` lo lee.

## Garantías

- Ningún valor de los exportados es uno de los azules de acento anteriores
  (`#2563EB`, `#1D4ED8`, `#3B82F6`, `#1E40AF`, `#0284C7`, `#0369A1`, `#075985`,
  `#0C4A6E`). `tokens.test.ts` lo comprueba.
- Cada par de la tabla de contraste de `data-model.md` pasa 4.5:1.
