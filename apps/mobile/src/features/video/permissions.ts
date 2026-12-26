import { PermissionsAndroid, Platform, type Permission } from "react-native";

/**
 * Asks Android for what the call needs, all in one go: the microphone, the camera for a call with
 * video, and nearby devices for a Bluetooth headset. Refusing one never stops the call. iPhone asks
 * by itself when the microphone or camera starts.
 */
export async function askForCall(video: boolean): Promise<{ microphone: boolean; camera: boolean }> {
  if (Platform.OS !== "android") return { microphone: true, camera: video };
  const { CAMERA, RECORD_AUDIO, BLUETOOTH_CONNECT } = PermissionsAndroid.PERMISSIONS;
  const wanted: Permission[] = [RECORD_AUDIO, ...(video ? [CAMERA] : []), ...(Number(Platform.Version) >= 31 ? [BLUETOOTH_CONNECT] : [])];
  const answers = await PermissionsAndroid.requestMultiple(wanted);
  const granted = (permission: Permission) => answers[permission] === PermissionsAndroid.RESULTS.GRANTED;
  return { microphone: granted(RECORD_AUDIO), camera: video && granted(CAMERA) };
}

/** The camera, when it is first turned on during a call. */
export async function askForCamera(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)) === PermissionsAndroid.RESULTS.GRANTED;
}

/** The microphone, when it is first turned on during a call. */
export async function askForMicrophone(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) === PermissionsAndroid.RESULTS.GRANTED;
}
