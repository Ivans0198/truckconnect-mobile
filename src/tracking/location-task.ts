import * as Battery from "expo-battery";
import * as TaskManager from "expo-task-manager";

import {
  pickLatestFix,
  toLocationPayload,
  TRACKING_TASK,
  type Fix,
} from "./fixes";
import {
  clearPendingUpTo,
  noteCapture,
  readNewestCapture,
  writePending,
} from "./pending-fix";
import { sendLocation } from "./send-location";
import { isTrackingRunning, noteDelivery } from "./tracking";

type TaskBody = { data: { locations?: Fix[] } | undefined; error: unknown };

async function batteryLevel(): Promise<number | null> {
  try {
    return await Battery.getBatteryLevelAsync();
  } catch {
    return null;
  }
}

// Cada entrega del sistema: de todas las posiciones se manda la más reciente.
// Sin red (o con un fallo del back) queda como la única pendiente; un 4xx se
// registra y se descarta.
async function handleDelivery({ data, error }: TaskBody): Promise<void> {
  if (error) {
    console.error("Location task received an error", error);
    return;
  }
  const locations = data?.locations ?? [];
  const latest = pickLatestFix(locations);
  if (latest === null) return;

  // Una entrega más vieja que otra ya manejada no se manda.
  const newest = await readNewestCapture();
  if (newest !== null && latest.timestamp < newest) return;
  await noteCapture(latest.timestamp);

  const payload = toLocationPayload(latest, await batteryLevel());
  const result = await sendLocation(payload);
  if (result === "retry") {
    // Un envío que falla justo cuando el seguimiento paró no se guarda.
    if (await isTrackingRunning())
      await writePending(payload, latest.timestamp);
  } else {
    await clearPendingUpTo(latest.timestamp);
  }
  await noteDelivery(locations, { fix: latest, payload });
}

// Tiene que correr al cargar el bundle (index.js lo importa antes del router):
// el sistema puede despertar la tarea sin que ninguna pantalla exista.
export function defineTrackingTask(): void {
  TaskManager.defineTask(TRACKING_TASK, handleDelivery);
}

defineTrackingTask();
