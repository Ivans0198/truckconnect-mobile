import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import { useInProgressOrders, useTodayOrders } from "@/orders/queries";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import {
  INCIDENT_DESCRIPTION_MAX,
  INCIDENT_REASON_OTHER_MAX,
  INCIDENT_TITLE_MAX,
} from "./constants";
import { EvidenceSection } from "./evidence-section";
import { FormSection } from "./form-section";
import { OrderPicker } from "./order-picker";
import { ReasonPicker } from "./reason-picker";
import { TextField } from "./text-field";
import { useIncidentForm } from "./use-incident-form";
import { useSubmitIncident } from "./use-submit-incident";
import { validateIncidentForm } from "./validation";

// El aviso de "enviado" se lee antes de pasar al detalle.
export const SENT_NOTICE_MS = 1500;
const TITLE_PLACEHOLDER = "e.g. Gate locked at Braeside";
const SENT_TEXT = "Report sent. The office has been notified";
export const QUEUED_TEXT = "Saved. It will send when you're back online";
const SENDING_TEXT = "Sending your report...";

export function ReportIncidentScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { orderId: orderIdParam } = useLocalSearchParams<{
    orderId?: string;
  }>();
  const today = useTodayOrders();
  const inProgress = useInProgressOrders();
  const { submit, isSending } = useSubmitIncident();

  // La orden de la ruta, si no la orden en curso, si no ninguna.
  const defaultOrderId = orderIdParam ?? inProgress.data?.[0]?.id ?? null;
  const state = useIncidentForm(defaultOrderId);
  const { form } = state;

  const [showErrors, setShowErrors] = useState(false);
  const [isConfirmingClose, setIsConfirmingClose] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);
  const [isQueued, setIsQueued] = useState(false);

  const validation = validateIncidentForm(form);
  const errors =
    showErrors && validation.kind === "invalid" ? validation.errors : {};

  // Con algo escrito, el botón atrás de Android pregunta antes de salir.
  const { isDirty } = state;
  useEffect(() => {
    if (!isDirty || sentId !== null || isQueued) return undefined;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setIsConfirmingClose(true);
        return true;
      },
    );
    return () => subscription.remove();
  }, [isDirty, sentId, isQueued]);

  useEffect(() => {
    if (sentId === null) return undefined;
    const timer = setTimeout(
      () => router.replace(`/incidents/${sentId}`),
      SENT_NOTICE_MS,
    );
    return () => clearTimeout(timer);
  }, [sentId]);

  useEffect(() => {
    if (!isQueued) return undefined;
    const timer = setTimeout(() => router.back(), SENT_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [isQueued]);

  const send = async (): Promise<void> => {
    if (isSending || sentId !== null || isQueued) return;
    setShowErrors(true);
    if (validation.kind === "invalid") return;
    setFailure(null);
    const outcome = await submit(validation.body, form.evidence);
    switch (outcome.kind) {
      case "sent":
        setSentId(outcome.incidentId);
        return;
      case "rejected":
      case "not-saved":
        setFailure(outcome.message);
        return;
      case "queued":
        setIsQueued(true);
        return;
      case "ignored":
        return;
    }
  };

  const close = (): void => {
    // Ya registrado o en la cola: no hay nada que descartar.
    if (sentId !== null) router.replace(`/incidents/${sentId}`);
    else if (isQueued) router.back();
    else if (isDirty) setIsConfirmingClose(true);
    else router.back();
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            Report incident
          </Text>
          <FormButton label="Close" isDisabled={isSending} onPress={close} />
        </View>

        <TextField
          label="Title"
          testID="incident-title"
          value={form.title}
          onChangeText={state.setTitle}
          max={INCIDENT_TITLE_MAX}
          placeholder={TITLE_PLACEHOLDER}
          error={errors.title ?? null}
        />

        <FormSection label="Reason" error={errors.reason ?? null}>
          <ReasonPicker selected={form.reason} onSelect={state.setReason} />
        </FormSection>

        {form.reason === "OTHER" ? (
          <TextField
            label="Other reason"
            testID="incident-reason-other"
            value={form.reasonOther}
            onChangeText={state.setReasonOther}
            max={INCIDENT_REASON_OTHER_MAX}
            error={errors.reasonOther ?? null}
          />
        ) : null}

        <TextField
          label="Description"
          testID="incident-description"
          value={form.description}
          onChangeText={state.setDescription}
          max={INCIDENT_DESCRIPTION_MAX}
          error={errors.description ?? null}
          isMultiline
        />

        <FormSection label="Order">
          <OrderPicker
            todayOrders={today.data ?? []}
            knownOrders={inProgress.data ?? []}
            selectedId={form.orderId}
            onSelect={state.setOrderId}
          />
        </FormSection>

        <EvidenceSection
          evidence={form.evidence}
          onAdd={state.addEvidence}
          onRemove={state.removeEvidence}
        />
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: insets.bottom + spacing.xl }]}
      >
        {failure !== null ? (
          <Text accessibilityLiveRegion="polite" style={styles.failure}>
            {failure}
          </Text>
        ) : null}
        {isSending ? (
          <Text accessibilityLiveRegion="polite" style={styles.progress}>
            {SENDING_TEXT}
          </Text>
        ) : null}
        {sentId !== null ? (
          <Text accessibilityLiveRegion="polite" style={styles.sent}>
            {SENT_TEXT}
          </Text>
        ) : null}
        {isQueued ? (
          <Text accessibilityLiveRegion="polite" style={styles.queued}>
            {QUEUED_TEXT}
          </Text>
        ) : null}
        <FormButton
          label="Submit report"
          variant="primary"
          isBusy={isSending}
          isDisabled={sentId !== null || isQueued}
          onPress={() => void send()}
        />
      </View>

      <ConfirmDialog
        visible={isConfirmingClose}
        title="Discard this report?"
        message="What you wrote and attached will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setIsConfirmingClose(false);
          router.back();
        }}
        onCancel={() => setIsConfirmingClose(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { gap: spacing.xl, padding: spacing.xl },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  title: {
    flexShrink: 1,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  // El envío queda siempre a la vista, también con el formulario largo.
  footer: {
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  failure: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
    backgroundColor: semantic.danger.background,
  },
  progress: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
  // Guardado en el teléfono, aún no en la oficina: ámbar, como "Pending sync".
  queued: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
    backgroundColor: semantic.warning.background,
  },
  sent: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.success.text,
    backgroundColor: semantic.success.background,
  },
});
