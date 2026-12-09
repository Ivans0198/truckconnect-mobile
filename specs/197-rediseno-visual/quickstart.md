# Quickstart: validar el rediseño

## Requisitos

- Dependencias instaladas (`fabrica-cmd install`).
- Para mirar la app en Android: el development build en el emulador
  (`pnpm android`), sin `EXPO_PUBLIC_API_URL` para usar los mocks.

## Chequeos automáticos

| Qué prueba | Comando | Resultado esperado |
| --- | --- | --- |
| Roles, contraste, regla de lint, estilos y contenido de cada pantalla | `fabrica-cmd test` | Verde, sin cambios en los tests de hoy que buscan textos |
| Ningún componente lee la paleta cruda | `fabrica-cmd lint` | Cero avisos |
| Tipos | `fabrica-cmd typecheck` | Verde |
| Capturas, axe y ergonomía (60 px, 16 px, sin scroll horizontal) | `fabrica-cmd e2e` | Verde; las capturas de referencia cambian y las acepta una persona desde el PR |

## A mano

1. Abrir cada pestaña en 393×852 y en 360×800 y compararla con su mockup en
   `docs/mockups/` y con la nota `<mockup>.notes.md` de al lado. Lo que la nota
   marca "Se quita" no aparece; lo que marca "Queda" está con su texto de hoy.
2. Recorrer Sign in, el detalle de orden, la orden en curso, el POD,
   Notifications y los incidentes: misma disposición que en `main`, sin azul
   de acento.
3. Buscar el azul anterior en el código:
   `grep -rniE '#(2563EB|1D4ED8|0284C7|0C4A6E)' src app` no devuelve nada.
4. Comparar las llamadas a la API: `git diff origin/main -- src/api` está vacío.
