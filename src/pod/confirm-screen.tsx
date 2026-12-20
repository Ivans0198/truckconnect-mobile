import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import type { OrderWithPending } from "@/offline/pending";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { DELIVERY_NOTES_MAX } from "./constants";
import {
  DeliveryCard,
  EarningsCard,
  FullPhoto,
  ProofOfDelivery,
} from "./confirm-summary";
import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { ExtraEvidence } from "./extra-evidence";
import type { PodOrder } from "./pod-files";
import { PodStepFrame } from "./pod-step-frame";
import { PodSuccess } from "./pod-success";
import { podSummaryOf } from "./summary";
import type { CompletePodDraft, PodDraft } from "./types";
import { useSubmitPod } from "./use-submit-pod";

// Paso 3: el resumen de lo capturado, las notas y el envío. Con la entrega
// registrada, la pantalla pasa a la confirmación.
export function PodConfirmScreen({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element {
  const [done, setDone] = useState<{
    orderNumber: string;
    isQueued: boolean;
    isSendingNow?: boolean;
  } | null>(null);
  if (done !== null) {
    return <PodSuccess {...done} />;
  }
  return (
    <PodStepFrame orderId={orderId} step="confirm">
      {({ driverId, order }) => (
        <ConfirmStep
          order={order}
          podOrder={{ driverId, orderId }}
          onDelivered={(orderNumber) =>
            setDone({ orderNumber, isQueued: false })
          }
          onQueued={(orderNumber, isSendingNow) =>
            setDone({ orderNumber, isQueued: true, isSendingNow })
          }
        />
      )}
    </PodStepFrame>
  );
}

type ConfirmStepProps = {
  order: OrderWithPending;
  podOrder: PodOrder;
  onDelivered: (orderNumber: string) => void;
  onQueued: (orderNumber: string, isSendingNow: boolean) => void;
};

function isComplete(draft: PodDraft | undefined): draft is CompletePodDraft {
  return draft?.photo != null && draft.signature != null;
}

// Sin foto o sin firma no hay nada que confirmar: se vuelve al paso que falta.
function ConfirmStep(props: ConfirmStepProps): React.JSX.Element | null {
  const { podOrder } = props;
  const draft = usePodDraftStore((s) => s.drafts[draftKeyOf(podOrder)]);
  const missing = isComplete(draft)
    ? null
    : draft?.photo == null
      ? "photo"
      : "signature";

  useEffect(() => {
    if (missing !== null) {
      router.replace(`/orders/${podOrder.orderId}/pod/${missing}`);
    }
  }, [missing, podOrder.orderId]);

  return isComplete(draft) ? <ConfirmForm {...props} draft={draft} /> : null;
}

function ConfirmForm({
  order,
  podOrder,
  onDelivered,
  onQueued,
  draft,
}: ConfirmStepProps & { draft: CompletePodDraft }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Un rechazo que no se arregla reintentando (FR-024): no se vuelve a enviar.
  const [isRejected, setIsRejected] = useState(false);
  const { isSubmitting, submit } = useSubmitPod({
    order: podOrder,
    orderView: order,
    onDelivered,
    onQueued,
  });
  const summary = podSummaryOf(order, draft);

  async function send(): Promise<void> {
    setMessage(null);
    const outcome = await submit();
    // Entregada o en cola: la pantalla ya pasó a la confirmación.
    if (outcome === null) return;
    if (outcome.kind === "delivered" || outcome.kind === "queued") return;
    setMessage(outcome.message);
    if (outcome.kind === "rejected") setIsRejected(true);
  }

  function editSignature(): void {
    usePodDraftStore.getState().setStep(podOrder, "signature");
    router.replace(`/orders/${podOrder.orderId}/pod/signature`);
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        testID="confirm-scroll"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View>
          <Text accessibilityRole="header" style={styles.title}>
            Review & confirm
          </Text>
          <Text style={styles.subtitle}>
            Everything looks good? Submit to mark as delivered.
          </Text>
        </View>
        <DeliveryCard summary={summary} />
        <ProofOfDelivery
          summary={summary}
          photo={draft.photo}
          signature={draft.signature}
          onOpenPhoto={() => setIsPhotoOpen(true)}
        />
        <ExtraEvidence order={podOrder} />
        <NotesField
          value={draft.notes}
          onChange={(notes) =>
            usePodDraftStore.getState().setNotes(podOrder, notes)
          }
        />
        <EarningsCard payoutCents={summary.payoutCents} />
      </ScrollView>
      <View
        style={[styles.footer, { paddingBottom: spacing.md + insets.bottom }]}
      >
        <Text
          accessibilityLiveRegion={isSubmitting ? "polite" : "assertive"}
          style={[styles.status, !isSubmitting && styles.statusError]}
        >
          {isSubmitting ? "Sending..." : message}
        </Text>
        <FormButton
          label="Submit & Mark Delivered"
          variant="success"
          isBusy={isSubmitting}
          isDisabled={isRejected}
          onPress={() => void send()}
        />
        {isRejected ? (
          <>
            <FormButton
              label="Back to order"
              onPress={() => router.dismissTo(`/orders/${podOrder.orderId}`)}
            />
            <FormButton
              label="Back to Home"
              onPress={() => router.dismissTo("/")}
            />
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="← Edit signature"
            disabled={isSubmitting}
            onPress={editSignature}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
          >
            <Text style={styles.editText}>← Edit signature</Text>
          </Pressable>
        )}
      </View>
      {isPhotoOpen ? (
        <FullPhoto photo={draft.photo} onClose={() => setIsPhotoOpen(false)} />
      ) : null}
    </View>
  );
}

type NotesFieldProps = { value: string; onChange: (text: string) => void };

function NotesField({ value, onChange }: NotesFieldProps): React.JSX.Element {
  return (
    <View style={styles.notes}>
      <View style={styles.notesHeader}>
        <Text style={styles.notesTitle}>Delivery notes</Text>
        <Text style={styles.optional}>Optional</Text>
      </View>
      <TextInput
        accessibilityLabel="Delivery notes"
        multiline
        value={value}
        maxLength={DELIVERY_NOTES_MAX}
        onChangeText={onChange}
        placeholder="Add any notes about the delivery (issues, damage, late arrival)..."
        placeholderTextColor={colors.textMuted}
        style={styles.notesInput}
      />
      <Text
        style={styles.counter}
      >{`${value.length}/${DELIVERY_NOTES_MAX}`}</Text>
    </View>
  );
}

const NOTES_MIN_HEIGHT = 96;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.lg },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  notes: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  notesHeader: { flexDirection: "row", justifyContent: "space-between" },
  notesTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  optional: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  notesInput: {
    minHeight: NOTES_MIN_HEIGHT,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    textAlignVertical: "top",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  counter: {
    textAlign: "right",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  status: {
    textAlign: "center",
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  statusError: { color: semantic.danger.text },
  edit: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  editText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  pressed: { opacity: 0.6 },
});
