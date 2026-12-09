use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

const APP_PAYLOAD: &[u8] = include_bytes!("../payload/SunCity-Developer-Feedback.exe");
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize, Clone)]
struct InstallProgress {
    percent: u8,
    message: String,
}

#[tauri::command]
fn get_default_install_dir() -> String {
    let base = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| "C:\\Users\\Public".to_string());
    PathBuf::from(base)
        .join("Sun City - Developer Feedback")
        .to_string_lossy()
        .to_string()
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

    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &script]);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd.output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(())
}

#[tauri::command]
async fn install_suncity(
    app: AppHandle,
    install_dir: String,
    create_desktop_shortcut: bool,
    create_start_menu_shortcut: bool,
) -> Result<String, String> {
    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 15,
            message: "Preparing installation folder...".into(),
        },
    );

    let dir = PathBuf::from(&install_dir);
    fs::create_dir_all(&dir).map_err(|e| format!("Cannot create folder: {e}"))?;

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 45,
            message: "Installing Sun City - Developer Feedback...".into(),
        },
    );

    let exe_path = dir.join("SunCity-Developer-Feedback.exe");
    fs::write(&exe_path, APP_PAYLOAD)
        .map_err(|e| format!("Failed to write executable (close running app first): {e}"))?;

    let exe_str = exe_path.to_string_lossy().to_string();

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 78,
            message: "Creating shortcuts...".into(),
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

    let _ = app.emit(
        "install-progress",
        InstallProgress {
            percent: 100,
            message: "Installation complete!".into(),
        },
    );

    Ok(exe_str)
}

#[tauri::command]
fn launch_installed_app(app: AppHandle, exe_path: String) -> Result<(), String> {
    Command::new(&exe_path)
        .spawn()
        .map_err(|e| format!("Failed to launch app: {e}"))?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn close_installer(app: AppHandle) {
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_default_install_dir,
            install_suncity,
            launch_installed_app,
            close_installer
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sun City Installer");
}
