type StartDecision = {
  isDev: boolean;
  isDemo: boolean;
  apiUrl: string | undefined;
};

// La decisión de producción vive aquí; index.js solo pasa los valores.
// Demo (EXPO_PUBLIC_DEMO=1) significa "sin back": responde aunque haya URL.
// Fuera de demo, un release nunca arranca los mocks. En desarrollo, definir
// EXPO_PUBLIC_API_URL significa "tengo back real"; una URL vacía o de solo
// espacios cuenta como no definida, igual que en resolveApiBaseUrl.
export function shouldStartDevMocks({
  isDev,
  isDemo,
  apiUrl,
}: StartDecision): boolean {
  if (isDemo) return true;
  return isDev && !apiUrl?.trim();
}
