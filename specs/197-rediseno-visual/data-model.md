# Data Model: Rediseño visual

El rediseño no cambia ningún dato del dominio ni de la API. El único "modelo"
nuevo son los tokens del tema: qué roles existen, qué valor tiene cada uno y
qué pares de color tienen que leerse.

## Paleta (`palette`, privada de `src/theme/`)

Colores del boceto con nombre propio. Solo `tokens.ts` la lee (regla de lint,
R1).

| Nombre | Valor | Uso |
| --- | --- | --- |
| `green900` | `#0B4A35` | acento presionado, texto de éxito, degradado |
| `green700` | `#0F5C42` | acento |
| `green500` | `#1F9D6B` | acento de éxito (gráficos) |
| `green50` | `#E1F0E9` | tinte |
| `ink900` | `#0E1A14` | texto |
| `ink600` | `#55655C` | texto secundario |
| `ink400` | `#8A9A91` | íconos inactivos (no texto) |
| `sand50` | `#F3F6F4` | fondo |
| `sand100` | `#EEF2F0` | celdas dentro de tarjetas |
| `sand200` | `#E1E8E4` | bordes |
| `white` | `#FFFFFF` | superficie |
| `amber50` | `#FFF6E3` | fondo suave de advertencia |
| `amber100` | `#FFF1D6` | fondo de advertencia |
| `amber500` | `#E8820C` | acento de advertencia (punto de Docs) |
| `amber800` | `#8A5300` | botón de advertencia |
| `amber900` | `#6B4200` | texto de advertencia |
| `red50` | `#FDE8E6` | fondo de peligro |
| `red600` | `#D92D20` | acento de peligro |
| `red700` | `#B42318` | texto de peligro |
| `blue50` | `#E9F0FF` | fondo de información |
| `blue800` | `#1E3FA8` | acento y texto de información |
| `violet600` | `#5B3FD1` | avatar del perfil (decorativo) |

Los colores de hoy que no tienen par en el boceto (la cámara oscura del POD,
el violeta de algunos estados de orden) se conservan como valores propios de
su grupo de roles (`cameraColors`, `semantic`), sin el azul anterior.

## Roles

Ver [contracts/theme-tokens.md](./contracts/theme-tokens.md): es la lista
cerrada que los componentes pueden leer.

## Pares que tienen que leerse (contraste)

`src/theme/tokens.test.ts` calcula el contraste WCAG de cada par y exige 4.5:1
(texto normal). Valores de referencia:

| Texto | Fondo | Contraste |
| --- | --- | --- |
| `colors.text` | `colors.background` | 16.4 |
| `colors.textMuted` | `colors.background` | 5.67 |
| `colors.textMuted` | `colors.surface` | 6.17 |
| `colors.onPrimary` | `colors.primary` | 7.99 |
| `colors.primary` | `colors.primaryTint` | 6.78 |
| `semantic.success.text` | `semantic.success.background` | 8.72 |
| `semantic.warning.text` | `semantic.warning.background` | 7.82 |
| `semantic.warning.text` | `semantic.warning.backgroundSoft` | 8.13 |
| `colors.onPrimary` | `semantic.warning.action` | 6.33 |
| `semantic.info.text` | `semantic.info.background` | 7.88 |
| `semantic.danger.text` | `semantic.danger.background` | 5.59 |
| `semantic.danger.text` | `colors.surface` | 6.57 |

Los acentos de éxito (`#1F9D6B`, 3.45:1) y advertencia (`#E8820C`, 2.75:1)
no están en la lista: solo rellenan gráficos y puntos, siempre junto a un
texto o un ícono.

## Forma

| Token | Valor | Uso |
| --- | --- | --- |
| `radius.chip` | 14 | chips y celdas |
| `radius.card` | 24 | tarjetas |
| `radius.hero` | 28 | tarjeta principal de cada pantalla |
| `radius.full` | 9999 | botones, barra inferior, avatar |
| `shadow.card` | `rgba(14,26,20,0.12)`, desplazamiento 0/8, difuminado 24 | barra inferior y tarjeta principal |

`radius.md`, `lg` y `xl` se conservan para lo que hoy los usa fuera del
boceto (formularios, diálogos).
