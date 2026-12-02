import { router } from "expo-router";
import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import { cameraColors, fontFamily, fontSize, spacing } from "@/theme/tokens";

import { CameraDenied, CameraExplanation } from "./camera-permission";
import { POD_MAX_FILE_BYTES } from "./constants";
import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { PodCamera } from "./pod-camera";
import { fileSize, keepPhoto, type PodOrder } from "./pod-files";
import { PodStepFrame } from "./pod-step-frame";
import { useCameraAccess } from "./use-camera-access";

const TOO_LARGE = "This photo is too large. Retake it.";
const NOT_SAVED =
  "The photo could not be saved. Check that the phone has free space and try again.";

type Shot = { uri: string; isTooLarge: boolean };

// Paso 1: la cámara, la vista previa y, con "Use photo", el borrador y el
// paso 2.
export function PodPhotoScreen({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element {
  return (
    <PodStepFrame orderId={orderId} step="photo" tone="dark">
      {({ driverId }) => <PhotoStep order={{ driverId, orderId }} />}
    </PodStepFrame>
  );
}

function PhotoStep({ order }: { order: PodOrder }): React.JSX.Element {
  const camera = useCameraAccess();
  const [shot, setShot] = useState<Shot | null>(null);

  // Mientras el sistema responde, el fondo oscuro: nada que parpadee.
  if (camera.status === "loading") return <View style={styles.dark} />;
  if (camera.status === "undetermined") {
    return <CameraExplanation onContinue={camera.request} />;
  }
  if (camera.status === "denied") return <CameraDenied />;

  if (shot === null) {
    return (
      <PodCamera onCaptured={async (uri) => setShot(await inspect(uri))} />
    );
  }
  return (
    // La foto descartada se queda en la caché de la cámara, que el sistema
    // vacía solo: no hay nada que limpiar a mano.
    <PhotoPreview order={order} shot={shot} onRetake={() => setShot(null)} />
  );
}

// El back rechaza una foto de más de POD_MAX_FILE_BYTES: se avisa ahora, no
// al enviar. Si el tamaño no se puede leer se deja pasar; el envío lo dirá.
async function inspect(uri: string): Promise<Shot> {
  try {
    return { uri, isTooLarge: (await fileSize(uri)) > POD_MAX_FILE_BYTES };
  } catch (cause) {
    console.error("The POD photo size could not be read", cause);
    return { uri, isTooLarge: false };
  }
}

type PhotoPreviewProps = {
  order: PodOrder;
  shot: Shot;
  onRetake: () => void;
};

function PhotoPreview({
  order,
  shot,
  onRetake,
}: PhotoPreviewProps): React.JSX.Element {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  async function savePhoto(): Promise<void> {
    setIsSaving(true);
    setError(null);
    try {
      const photo = await keepPhoto(order, shot.uri);
      const drafts = usePodDraftStore.getState();
      // Con un borrador (el conductor volvió con "Retake") solo cambia la
      // foto: la firma, el nombre y el rol se conservan.
      if (drafts.drafts[draftKeyOf(order)] === undefined) {
        drafts.createDraft({ ...order, photo });
      } else {
        drafts.setPhoto(order, photo);
      }
      drafts.setStep(order, "signature");
    } catch (cause) {
      console.error("The POD photo could not be kept", cause);
      setError(NOT_SAVED);
      setIsSaving(false);
      return;
    }
    router.replace(`/orders/${order.orderId}/pod/signature`);
  }

  const message = shot.isTooLarge ? TOO_LARGE : error;
  return (
    <View style={styles.dark}>
      <Image
        testID="photo-preview"
        accessibilityLabel="The photo you just took"
        source={{ uri: shot.uri }}
        resizeMode="contain"
        style={styles.preview}
      />
      <View
        style={[styles.actions, { paddingBottom: spacing.lg + insets.bottom }]}
      >
        {message === null ? null : (
          <Text accessibilityLiveRegion="assertive" style={styles.message}>
            {message}
          </Text>
        )}
        {shot.isTooLarge ? null : (
          <FormButton
            label="Use photo"
            variant="primary"
            isBusy={isSaving}
            onPress={() => void savePhoto()}
          />
        )}
        <FormButton
          label="Retake"
          isOnDark
          isDisabled={isSaving}
          onPress={onRetake}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: cameraColors.background },
  preview: { flex: 1 },
  actions: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  message: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: cameraColors.text,
  },
});
