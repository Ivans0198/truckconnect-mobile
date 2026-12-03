// La única lectura de la bandera. El literal es a propósito: Metro reemplaza
// process.env.EXPO_PUBLIC_DEMO en el bundle, y los tests mockean este módulo.
export const isDemo = process.env.EXPO_PUBLIC_DEMO === "1";
