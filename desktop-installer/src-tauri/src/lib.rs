use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use tauri::{AppHandle, Emitter, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(
        hwnd: *mut core::ffi::c_void,
        dw_attribute: u32,
        pv_attribute: *const core::ffi::c_void,
        cb_attribute: u32,
    ) -> i32;
}

#[cfg(target_os = "windows")]
fn apply_macos_window_frame(window: &tauri::WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        let h = hwnd.0;
        unsafe {
            // DWMWA_WINDOW_CORNER_PREFERENCE (33) = DWMWCP_ROUND (2)
            let corner: u32 = 2;
            DwmSetWindowAttribute(h, 33, (&corner as *const u32).cast(), 4);
            // DWMWA_BORDER_COLOR (34) = DWMWA_COLOR_NONE (0xFFFFFFFE) — removes white outer border
            let no_border: u32 = 0xFFFFFFFE;
            DwmSetWindowAttribute(h, 34, (&no_border as *const u32).cast(), 4);
        }
    }
}

const APP_PAYLOAD: &[u8] = include_bytes!("../payload/SunCity-Developer-Feedback.exe");
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize, Clone)]
struct InstallProgress {
    percent: u8,
    message: String,
}

#[derive(Serialize)]
struct InstallStatus {
    installed: bool,
    install_dir: String,
    exe_path: String,
}

fn default_dir() -> PathBuf {
    let base = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| "C:\\Users\\Public".to_string());
    PathBuf::from(base).join("Sun City - Developer Feedback")
}

#[tauri::command]
fn get_install_status() -> InstallStatus {
    let dir = default_dir();
    let exe = dir.join("SunCity-Developer-Feedback.exe");
    InstallStatus {
        installed: exe.exists(),
        install_dir: dir.to_string_lossy().to_string(),
        exe_path: exe.to_string_lossy().to_string(),
    }
}

fn run_ps_hidden(script: &str) -> Result<(), String> {
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script]);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(())
}

fn create_shortcut(target_exe: &str, shortcut_path: &str) -> Result<(), String> {
    let escaped_target = target_exe.replace('\'', "''");
    let escaped_lnk = shortcut_path.replace('\'', "''");
    let script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut('{escaped_lnk}'); \
         $s.TargetPath = '{escaped_target}'; \
         $s.WorkingDirectory = Split-Path -Parent '{escaped_target}'; \
         $s.IconLocation = '{escaped_target},0'; \
         $s.Description = 'Sun City - Developer Feedback'; \
         $s.Save()"
    );
    run_ps_hidden(&script)
}

fn stop_running_app() {
    let _ = run_ps_hidden("Stop-Process -Name 'SunCity-Developer-Feedback' -Force -ErrorAction SilentlyContinue; Stop-Process -Name 'suncity-developer-feedback' -Force -ErrorAction SilentlyContinue");
}

#[tauri::command]
async fn install_suncity(
    app: AppHandle,
    install_dir: String,
    create_desktop_shortcut: bool,
    create_start_menu_shortcut: bool,
    autostart: bool,
) -> Result<String, String> {
    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 15,
            message: "กำลังเตรียมโฟลเดอร์ติดตั้ง...".into(),
        },
    );

    stop_running_app();
    let dir = PathBuf::from(&install_dir);
    fs::create_dir_all(&dir).map_err(|e| format!("ไม่สามารถสร้างโฟลเดอร์ได้: {e}"))?;

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 48,
            message: "กำลังคัดลอกไฟล์ Sun City - Developer Feedback...".into(),
        },
    );

    let exe_path = dir.join("SunCity-Developer-Feedback.exe");
    fs::write(&exe_path, APP_PAYLOAD)
        .map_err(|e| format!("เขียนไฟล์ไม่สำเร็จ (กรุณาปิดโปรแกรม Sun City ที่เปิดอยู่ก่อน): {e}"))?;

    let exe_str = exe_path.to_string_lossy().to_string();

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 78,
            message: "กำลังสร้างชอร์ตคัตและตั้งค่าการเริ่มทำงาน...".into(),
        },
    );

    if create_desktop_shortcut {
        if let Ok(user_profile) = std::env::var("USERPROFILE") {
            let desktop_lnk = PathBuf::from(user_profile)
                .join("Desktop")
                .join("Sun City - Developer Feedback.lnk");
            let _ = create_shortcut(&exe_str, &desktop_lnk.to_string_lossy());
        }
    }

    if create_start_menu_shortcut {
        if let Ok(appdata) = std::env::var("APPDATA") {
            let start_dir = PathBuf::from(appdata)
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs");
            let _ = fs::create_dir_all(&start_dir);
            let start_lnk = start_dir.join("Sun City - Developer Feedback.lnk");
            let _ = create_shortcut(&exe_str, &start_lnk.to_string_lossy());
        }
    }

    if let Ok(appdata) = std::env::var("APPDATA") {
        let startup_lnk = PathBuf::from(appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Startup")
            .join("Sun City - Developer Feedback.lnk");
        if autostart {
            let _ = create_shortcut(&exe_str, &startup_lnk.to_string_lossy());
        } else {
            let _ = fs::remove_file(&startup_lnk);
        }
    }

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 100,
            message: "ติดตั้งเสร็จสมบูรณ์!".into(),
        },
    );

    Ok(exe_str)
}

#[tauri::command]
async fn uninstall_suncity(app: AppHandle, install_dir: String) -> Result<(), String> {
    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 25,
            message: "กำลังปิดโปรแกรม Sun City...".into(),
        },
    );
    stop_running_app();

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 60,
            message: "กำลังลบชอร์ตคัตและไฟล์โปรแกรม...".into(),
        },
    );

    if let Ok(user_profile) = std::env::var("USERPROFILE") {
        let _ = fs::remove_file(
            PathBuf::from(user_profile)
                .join("Desktop")
                .join("Sun City - Developer Feedback.lnk"),
        );
    }
    if let Ok(appdata) = std::env::var("APPDATA") {
        let programs = PathBuf::from(appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs");
        let _ = fs::remove_file(programs.join("Sun City - Developer Feedback.lnk"));
        let _ = fs::remove_file(
            programs
                .join("Startup")
                .join("Sun City - Developer Feedback.lnk"),
        );
    }

    let dir = PathBuf::from(&install_dir);
    if dir.exists() {
        let _ = fs::remove_dir_all(&dir);
    }

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 100,
            message: "ถอนการติดตั้งเรียบร้อยแล้ว".into(),
        },
    );
    Ok(())
}

#[tauri::command]
fn launch_installed_app(app: AppHandle, exe_path: String) -> Result<(), String> {
    Command::new(&exe_path)
        .spawn()
        .map_err(|e| format!("ไม่สามารถเปิดโปรแกรมได้: {e}"))?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn close_installer(app: AppHandle) {
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(target_os = "windows")]
            if let Some(win) = app.get_webview_window("main") {
                apply_macos_window_frame(&win);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_install_status,
            install_suncity,
            uninstall_suncity,
            launch_installed_app,
            close_installer
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sun City Installer");
}
