import * as SecureStore from "expo-secure-store";

export const SPLASH_SOUND_KEY = "sb_mobile_splash_sound_v1";

/** Sound is enabled by default per the branded intro request; failures fail quiet. */
export async function readSplashSoundEnabled(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(SPLASH_SOUND_KEY)) !== "0";
  } catch {
    return false;
  }
}

export async function writeSplashSoundEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(SPLASH_SOUND_KEY, enabled ? "1" : "0");
}
