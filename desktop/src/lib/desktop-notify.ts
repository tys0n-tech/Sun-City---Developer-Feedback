import { invoke } from "@tauri-apps/api/core";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { isTauriRuntime } from "./tauri";

const SOUND_KEY = "suncity:notif-sound";

export function getNotificationSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(SOUND_KEY) !== "off";
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SOUND_KEY, enabled ? "on" : "off");
}

export function playNotificationChime(): void {
  if (!getNotificationSoundEnabled() || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Pleasant two-tone glass chime (C6 -> E6)
    const freqs = [1046.5, 1318.5];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.35);
    });

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context errors when autoplay blocked
  }
}

export async function ensureDesktopNotificationPermission(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const permission = await requestPermission();
      granted = permission === "granted";
    }
    return granted;
  } catch {
    return false;
  }
}

export async function sendDesktopNotification(
  title: string,
  body: string,
): Promise<void> {
  playNotificationChime();
  if (!isTauriRuntime()) return;
  try {
    // Call native Rust command directly (uses registered Windows AUMID + WinRT fallback)
    await invoke("send_windows_notification", { title, body });
    return;
  } catch {
    // Fallback to JS notification plugin
  }
  try {
    const granted = await ensureDesktopNotificationPermission();
    if (granted) {
      sendNotification({ title, body });
    }
  } catch {
    // Ignore
  }
}
