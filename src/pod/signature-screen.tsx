import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type Svg from "react-native-svg";

import { FormButton } from "@/compliance/form-button";
import { formatAud } from "@/format/money";
import { formatMelbourneTime } from "@/format/time";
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

import {
  RECEIVER_NAME_MAX,
  RECEIVER_ROLE_MAX,
  SIGNATURE_PAD_HEIGHT,
} from "./constants";
import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { exportSignature } from "./export-signature";
import { locationCheckOf, type LocationCheck } from "./location-check";
import { LocationRow } from "./location-row";
import { podLocation } from "./pod-location";
import { writeSignature, type PodOrder } from "./pod-files";
import { PodStepFrame } from "./pod-step-frame";
import { SignaturePad, type Stroke } from "./signature-pad";
import type { PodDraft } from "./types";
import { hasFormErrors, validateSignatureForm } from "./validation";

const NOT_SAVED =
  "The signature could not be saved. Check that the phone has free space and try again.";
const NAME_ERRORS = {
  "too-short": "Enter the name of the person who signs",
  "too-long": `The name can have up to ${RECEIVER_NAME_MAX} characters`,
} as const;
const ROLE_ERROR = `The role can have up to ${RECEIVER_ROLE_MAX} characters`;

// Paso 2: la foto tomada, la firma del receptor, su nombre y su rol. "Complete
// delivery" guarda la firma como PNG y abre el paso 3.
export function PodSignatureScreen({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element {
  return (
    <PodStepFrame orderId={orderId} step="signature">
      {({ driverId, order }) => (
        <SignatureStep order={order} podOrder={{ driverId, orderId }} />
      )}
    </PodStepFrame>
  );
}

type SignatureStepProps = { order: OrderWithPending; podOrder: PodOrder };

function SignatureStep({
  order,
  podOrder,
}: SignatureStepProps): React.JSX.Element | null {
  const draft = usePodDraftStore((s) => s.drafts[draftKeyOf(podOrder)]);
  const hasPhoto = draft?.photo != null;

  // Sin foto no hay paso 2: se vuelve a la cámara.
  useEffect(() => {
    if (!hasPhoto) router.replace(`/orders/${podOrder.orderId}/pod/photo`);
  }, [hasPhoto, podOrder.orderId]);

  if (draft === undefined || draft.photo === null) return null;
  return <SignatureForm order={order} podOrder={podOrder} draft={draft} />;
}

type SignatureFormProps = SignatureStepProps & { draft: PodDraft };

function SignatureForm({
  order,
  podOrder,
  draft,
}: SignatureFormProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const drafts = usePodDraftStore.getState;
  const svgRef = useRef<Svg | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const padSize = useRef({ width: 0, height: SIGNATURE_PAD_HEIGHT });
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [savedUri, setSavedUri] = useState(draft.signature?.uri ?? null);
  const [name, setName] = useState(draft.receiverName);
  const [role, setRole] = useState(draft.receiverRole);
  const [isDrawing, setIsDrawing] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const location = useLocationCheck(order);

  const errors = validateSignatureForm({
    hasStrokes: strokes.length > 0 || savedUri !== null,
    receiverName: name,
    receiverRole: role,
  });
  const visible = showErrors ? errors : null;

  const { driverId, orderId } = podOrder;
  const clearSaved = useCallback(() => {
    setSavedUri(null);
    const store = usePodDraftStore.getState();
    const key = draftKeyOf({ driverId, orderId });
    if (store.drafts[key]?.signature != null) {
      store.setSignature({ driverId, orderId }, null);
    }
  }, [driverId, orderId]);

  function change(next: { name: string; role: string }): void {
    setName(next.name);
    setRole(next.role);
    drafts().setReceiver(podOrder, next);
  }

  // Una firma nueva se exporta y se escribe; sin trazos nuevos vale la que ya
  // estaba guardada.
  async function saveSignature(): Promise<PodDraft["signature"]> {
    if (strokes.length === 0)
      return drafts().drafts[draftKeyOf(podOrder)]?.signature ?? null;
    const base64 = await exportSignature({
      svg: svgRef.current,
      strokes,
      ...padSize.current,
    });
    return writeSignature(podOrder, base64);
  }

  async function run(afterSave: () => void): Promise<void> {
    setIsBusy(true);
    setMessage(null);
    try {
      drafts().setSignature(podOrder, await saveSignature());
    } catch (cause) {
      console.error("The POD signature could not be saved", cause);
      setMessage(NOT_SAVED);
      setIsBusy(false);
      return;
    }
    afterSave();
  }

  function complete(): void {
    setShowErrors(true);
    if (hasFormErrors(errors)) {
      // Los campos están al final: sin firma pendiente se llevan a la vista.
      if (errors.signature === null) {
        requestAnimationFrame(() => scrollRef.current?.scrollToEnd());
      }
      return;
    }
    void run(() => {
      drafts().setReceiver(podOrder, { name: name.trim(), role: role.trim() });
      drafts().setStep(podOrder, "confirm");
      router.replace(`/orders/${podOrder.orderId}/pod/confirm`);
    });
  }

  // "Retake" no pierde nada: lo dibujado se guarda y el nombre y el rol ya
  // viven en el borrador. Sin trazos no hay nada que guardar.
  function retake(): void {
    const leave = (): void => {
      drafts().setStep(podOrder, "photo");
      router.replace(`/orders/${podOrder.orderId}/pod/photo`);
    };
    if (strokes.length === 0) leave();
    else void run(leave);
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        testID="signature-scroll"
        scrollEnabled={!isDrawing}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <PhotoCard
          draft={draft}
          suburb={order.deliverySuburb}
          onRetake={retake}
          isDisabled={isBusy}
        />
        <SignaturePad
          strokes={strokes}
          onStrokesChange={setStrokes}
          savedUri={savedUri}
          onClearSaved={clearSaved}
          svgRef={svgRef}
          onLayoutSize={(size) => {
            padSize.current = size;
          }}
          onDrawingChange={setIsDrawing}
          showEmptyError={visible?.signature === "empty"}
        />
        <Field
          label="Receiver's name"
          isRequired
          value={name}
          maxLength={RECEIVER_NAME_MAX}
          error={
            visible?.receiverName ? NAME_ERRORS[visible.receiverName] : null
          }
          onChange={(text) => change({ name: text, role })}
        />
        <Field
          label="Role or title (optional)"
          value={role}
          maxLength={RECEIVER_ROLE_MAX}
          error={visible?.receiverRole ? ROLE_ERROR : null}
          onChange={(text) => change({ name, role: text })}
        />
        <LocationRow check={location} address={order.deliveryAddress} />
      </ScrollView>
      <View
        style={[styles.footer, { paddingBottom: spacing.md + insets.bottom }]}
      >
        {message === null ? null : (
          <Text accessibilityLiveRegion="assertive" style={styles.message}>
            {message}
          </Text>
        )}
        <FormButton
          label="Complete delivery"
          testID="complete-delivery"
          variant="success"
          isBusy={isBusy}
          onPress={complete}
        />
        <Text style={styles.summary}>{summaryOf(order)}</Text>
      </View>
    </View>
  );
}

function summaryOf(order: OrderWithPending): string {
  const pallets = `${order.totalPallets} ${order.totalPallets === 1 ? "pallet" : "pallets"}`;
  return `Order ${order.orderNumber} · ${pallets} · ${formatAud(order.driverPayoutCents)} to payout`;
}

// La posición es informativa: se lee una vez al entrar, sin pedir permisos.
function useLocationCheck(order: OrderWithPending): LocationCheck {
  const [check, setCheck] = useState<LocationCheck>({ kind: "unknown" });
  const { deliveryLat, deliveryLng } = order;
  useEffect(() => {
    let isCurrent = true;
    void podLocation().then((position) => {
      if (isCurrent) {
        setCheck(locationCheckOf(position, { deliveryLat, deliveryLng }));
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [deliveryLat, deliveryLng]);
  return check;
}

type PhotoCardProps = {
  draft: PodDraft;
  suburb: string;
  onRetake: () => void;
  isDisabled: boolean;
};

function PhotoCard({
  draft,
  suburb,
  onRetake,
  isDisabled,
}: PhotoCardProps): React.JSX.Element {
  const photo = draft.photo;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Photo captured</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retake"
          disabled={isDisabled}
          onPress={onRetake}
          style={({ pressed }) => [styles.retake, pressed && styles.pressed]}
        >
          <Text style={styles.retakeText}>Retake</Text>
        </Pressable>
      </View>
      {photo === null ? null : (
        <View>
          <Image
            accessibilityLabel="The captured photo"
            source={{ uri: photo.uri }}
            resizeMode="cover"
            style={styles.photo}
          />
          <Text style={styles.badge}>
            {`${formatMelbourneTime(photo.capturedAt)} · ${suburb} VIC`}
          </Text>
        </View>
      )}
    </View>
  );
}

type FieldProps = {
  label: string;
  isRequired?: boolean;
  value: string;
  maxLength: number;
  error: string | null;
  onChange: (text: string) => void;
};

function Field({
  label,
  isRequired = false,
  value,
  maxLength,
  error,
  onChange,
}: FieldProps): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {isRequired ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        maxLength={maxLength}
        onChangeText={onChange}
        autoCapitalize="words"
        style={[styles.input, error !== null && styles.inputError]}
      />
      {error === null ? null : (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

const PHOTO_HEIGHT = 132;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.lg },
  card: {
    overflow: "hidden",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: spacing.lg,
  },
  cardTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  retake: {
    minWidth: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  retakeText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
  pressed: { opacity: 0.6 },
  photo: { width: "100%", height: PHOTO_HEIGHT },
  badge: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    overflow: "hidden",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: "rgba(15, 23, 42, 0.80)",
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
  field: { gap: spacing.sm },
  label: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  required: { color: semantic.danger.text },
  input: {
    minHeight: TOUCH_TARGET_MIN,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  inputError: { borderColor: semantic.danger.accent, borderWidth: 2 },
  error: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  message: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  summary: {
    textAlign: "center",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
