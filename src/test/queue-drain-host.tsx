import { useQueueDrain } from "@/offline/use-queue-drain";

// Lo que el layout de las pestañas monta en la app: los tests de pantalla lo
// ponen al lado de la pantalla para que la cola se drene como en producción.
export function QueueDrainHost(): null {
  useQueueDrain();
  return null;
}
