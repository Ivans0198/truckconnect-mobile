import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { timeIfOffline } from "@/offline/occurred-at";
import { useQueueStore } from "@/offline/queue-store";
import type { OrderWithPending } from "@/offline/pending";
import {
  fetchOrder,
  ORDERS_KEY,
  OrderUnavailableError,
  orderKey,
} from "@/orders/queries";

import {
  draftKeyOf,
  expireDraft,
  releaseDraft,
  usePodDraftStore,
} from "./draft-store";
import { enqueuePod } from "./enqueue-pod";
import { podLocation } from "./pod-location";
import { discardPodFiles, type PodOrder } from "./pod-files";
import { sendPod } from "./send-pod";
import type { PodPayload, SubmitOutcome } from "./types";

export const NOT_SAVED_MESSAGE =
  "The delivery could not be saved on this phone. Try again.";

export const UNREADABLE_MESSAGE =
  "The photo or the signature could not be read from the phone. Go back and capture it again.";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

const REJECTED_MESSAGES: Record<number, string> = {
  [HTTP_BAD_REQUEST]:
    "This order is no longer at the delivery stop, so the delivery was not registered.",
  [HTTP_FORBIDDEN]:
    "This order is not assigned to you, so the delivery was not registered.",
  [HTTP_NOT_FOUND]:
    "This order is no longer available, so the delivery was not registered.",
};
const REJECTED_FALLBACK = "The delivery was not registered.";

type SubmitPod = {
  isSubmitting: boolean;
  // `null` si ya hay un envío en curso: el toque se ignora.
  submit: () => Promise<SubmitOutcome | null>;
};

type Options = {
  order: PodOrder;
  orderView: OrderWithPending;
  // Se avisa antes de borrar el borrador, para que la pantalla ya no lo pida.
  onDelivered: (orderNumber: string) => void;
  // Lo mismo cuando el POD queda en la cola: los archivos siguen en el teléfono.
  onQueued: (orderNumber: string, isSendingNow: boolean) => void;
};

// El borrador listo para enviar: sin foto o firma no hay nada que mandar.
function payloadOf(
  order: PodOrder,
  location: PodPayload["location"],
  keys: PodPayload["keys"],
): PodPayload {
  const draft = usePodDraftStore.getState().drafts[draftKeyOf(order)];
  if (draft?.photo == null || draft.signature == null) {
    throw new Error(`The POD draft of order ${order.orderId} is incomplete`);
  }
  const role = draft.receiverRole.trim();
  const notes = draft.notes.trim();
  return {
    kind: "pod",
    orderId: order.orderId,
    files: { photo: draft.photo, signature: draft.signature },
    receiver: {
      name: draft.receiverName.trim(),
      role: role === "" ? null : role,
    },
    notes: notes === "" ? null : notes,
    location,
    keys,
  };
}

// Con el POD registrado ya no hay borrador que cuidar: un archivo que no se
// borra se registra, no cambia el resultado de la entrega.
async function clearDraft(order: PodOrder): Promise<void> {
  try {
    await discardPodFiles(order);
  } catch (cause) {
    console.error("The POD files could not be deleted after sending", cause);
  }
  releaseDraft(order);
}

// Hay en la cola un cambio de estado o un archivo de la orden: el POD va
// detrás, no puede mandarse antes.
function hasQueued(
  kind: "order-status" | "evidence",
  { driverId, orderId }: PodOrder,
): boolean {
  return useQueueStore
    .getState()
    .actions.some(
      (action) =>
        action.kind === kind &&
        action.driverId === driverId &&
        action.orderId === orderId,
    );
}

// Un rechazo con red: si la orden ya no está en AT_DELIVERY (o ya no es del
// conductor), el borrador deja de ser retomable y vence (FR-028). Si la orden
// no se puede leer ahora, no se toca.
async function expireIfOutOfDelivery(order: PodOrder): Promise<void> {
  try {
    const real = await fetchOrder(order.orderId);
    if (real.status !== "AT_DELIVERY") expireDraft(order);
  } catch (error) {
    if (error instanceof OrderUnavailableError) expireDraft(order);
  }
}

// "Submit & Mark Delivered": con red sube y registra; sin red, o si el envío
// falla por la red o el servidor, el POD entra en la cola (regla 3). Un segundo
// toque mientras envía no hace nada.
export function useSubmitPod({
  order,
  orderView,
  onDelivered,
  onQueued,
}: Options): SubmitPod {
  const queryClient = useQueryClient();
  const isSending = useRef(false);
  // Las claves de lo ya subido: un reintento no sube de nuevo ese archivo.
  const uploadedKeys = useRef<PodPayload["keys"]>({
    photo: null,
    signature: null,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // El POD pasa a la cola con las claves que ya tenga; los archivos no se
  // borran: son los del POD encolado.
  function queue(
    position: PodPayload["location"],
    time: Pick<PodPayload, "submittedAt" | "occurredAt" | "serverAnswered">,
    isSendingNow = false,
  ): SubmitOutcome {
    const { kind: _kind, ...pod } = payloadOf(
      order,
      position,
      uploadedKeys.current,
    );
    try {
      enqueuePod({ ...pod, ...time }, order.driverId);
    } catch (cause) {
      console.error("The POD could not be queued", cause);
      return { kind: "not-saved", message: NOT_SAVED_MESSAGE };
    }
    onQueued(orderView.orderNumber, isSendingNow);
    releaseDraft(order);
    return { kind: "queued", orderNumber: orderView.orderNumber };
  }

  async function run(): Promise<SubmitOutcome> {
    // Antes del GPS y de las subidas, que pueden tardar.
    const submittedAt = new Date().toISOString();
    const position = await podLocation();
    const hasQueuedStep = hasQueued("order-status", order);
    const hasQueuedFile = hasQueued("evidence", order);
    if (!onlineManager.isOnline() || hasQueuedStep || hasQueuedFile) {
      const time = timeIfOffline(
        order,
        useQueueStore.getState().actions,
        submittedAt,
      );
      const isSendingNow = !hasQueuedStep && time.occurredAt === undefined;
      return queue(position, { submittedAt, ...time }, isSendingNow);
    }
    const result = await sendPod(
      payloadOf(order, position, uploadedKeys.current),
      {
        onKey: (asset, key) => {
          uploadedKeys.current = { ...uploadedKeys.current, [asset]: key };
        },
      },
    );
    if (result.kind === "rejected") {
      await expireIfOutOfDelivery(order);
      return {
        kind: "rejected",
        message: REJECTED_MESSAGES[result.status] ?? REJECTED_FALLBACK,
      };
    }
    if (result.kind === "retry") {
      uploadedKeys.current = result.keys;
      return queue(position, {
        submittedAt,
        ...(result.offline
          ? { occurredAt: submittedAt }
          : { serverAnswered: true }),
      });
    }
    queryClient.setQueryData(orderKey(order.orderId), result.order);
    void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    onDelivered(orderView.orderNumber);
    await clearDraft(order);
    return { kind: "delivered", orderNumber: orderView.orderNumber };
  }

  async function submit(): Promise<SubmitOutcome | null> {
    if (isSending.current) return null;
    isSending.current = true;
    setIsSubmitting(true);
    try {
      return await run();
    } catch (cause) {
      console.error("The POD could not be sent", cause);
      return { kind: "not-sent", message: UNREADABLE_MESSAGE };
    } finally {
      isSending.current = false;
      setIsSubmitting(false);
    }
  }

  return { isSubmitting, submit };
}
