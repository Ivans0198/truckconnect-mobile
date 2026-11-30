import { CameraView } from "expo-camera";
import { useRef, useState } from "react";
import { StyleSheet } from "react-native";

import { CameraChrome } from "./camera-chrome";
import { POD_PHOTO_QUALITY } from "./constants";

const CAPTURE_ERROR = "The photo could not be taken. Try again.";

type PodCameraProps = { onCaptured: (cacheUri: string) => Promise<void> };

// La cámara trasera con el visor del mockup 15. La foto llega a la caché y
// quien llama decide qué hacer con ella.
export function PodCamera({ onCaptured }: PodCameraProps): React.JSX.Element {
  const camera = useRef<CameraView>(null);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [isTaking, setIsTaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function capture(): Promise<void> {
    if (isTaking || camera.current === null) return;
    setIsTaking(true);
    setError(null);
    try {
      const picture = await camera.current.takePictureAsync({
        quality: POD_PHOTO_QUALITY,
      });
      await onCaptured(picture.uri);
    } catch (cause) {
      console.error("The POD photo could not be taken", cause);
      setError(CAPTURE_ERROR);
    } finally {
      setIsTaking(false);
    }
  }

  return (
    <CameraChrome
      isFlashOn={isFlashOn}
      onToggleFlash={() => setIsFlashOn((on) => !on)}
      onShutter={() => void capture()}
      errorMessage={error}
    >
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash={isFlashOn ? "on" : "off"}
      />
    </CameraChrome>
  );
}
