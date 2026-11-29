// Un error que reintentar no arregla (una orden que ya no es del conductor):
// la query lo muestra de inmediato en vez de esperar los reintentos.
export class NotRetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotRetryableError";
  }
}
