import { Asset } from "expo-asset";
import { useState } from "react";
import { Image, StyleSheet } from "react-native";

import { CameraChrome } from "./camera-chrome";

// En Expo web no hay cámara que probar: el visor es la foto fija de pruebas
// y el disparador la devuelve (research R15).
const TEST_PHOTO = require("../../assets/test/pod-photo.jpg") as number;

type PodCameraProps = { onCaptured: (cacheUri: string) => Promise<void> };

export function PodCamera({ onCaptured }: PodCameraProps): React.JSX.Element {
  const [isFlashOn, setIsFlashOn] = useState(false);
  const source = Asset.fromModule(TEST_PHOTO);
  return (
    <CameraChrome
      isFlashOn={isFlashOn}
      onToggleFlash={() => setIsFlashOn((on) => !on)}
      onShutter={() => void onCaptured(source.uri)}
      errorMessage={null}
    >
      <Image
        source={TEST_PHOTO}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
        style={StyleSheet.absoluteFill}
      />
    </CameraChrome>
  );
}
