import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import type { OrderWithPending } from "@/offline/pending";
import { ORDERS_KEY, orderKey } from "@/orders/queries";

import { releaseDraft, usePodDraftStore, draftKeyOf } from "./draft-store";
import { podLocation } from "./pod-location";
import { discardPodFiles, type PodOrder } from "./pod-files";
import { sendPod } from "./send-pod";
import type { PodPayload, SubmitOutcome } from "./types";

export const RETRYABLE_MESSAGE =
  "Could not send. Check your connection and try again.";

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

// "Submit & Mark Delivered" con red: sube, registra y deja la orden entregada
// en la caché. Un segundo toque mientras envía no hace nada.
export function useSubmitPod({
  order,
  orderView,
  onDelivered,
}: Options): SubmitPod {
  const queryClient = useQueryClient();
  const isSending = useRef(false);
  // Las claves de lo ya subido: un reintento no sube de nuevo ese archivo.
  const uploadedKeys = useRef<PodPayload["keys"]>({
    photo: null,
    signature: null,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function run(): Promise<SubmitOutcome> {
    const position = await podLocation();
    const result = await sendPod(
      payloadOf(order, position, uploadedKeys.current),
      {
        onKey: (asset, key) => {
          uploadedKeys.current = { ...uploadedKeys.current, [asset]: key };
        },
      },
    );
    if (result.kind === "rejected") {
      return {
        kind: "rejected",
        message: REJECTED_MESSAGES[result.status] ?? REJECTED_FALLBACK,
      };
    }
    if (result.kind === "retry") {
      return { kind: "not-sent", message: RETRYABLE_MESSAGE };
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
