import { invoke } from "@tauri-apps/api/core";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

export async function hideToTray(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("hide_to_tray").catch(() => {});
}

export async function showMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("show_main_window").catch(() => {});
}

export async function quitDesktopApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quit_app").catch(() => {});
}
