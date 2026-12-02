//! 桌面封装入口：启动前把旧品牌 identifier 下的应用数据搬到新位置。

use std::path::PathBuf;

/// 当前产品 identifier，必须与 tauri.conf.json 的 `identifier` 一致。
const APP_ID: &str = "com.metacrypto.editor";
/// 旧品牌 identifier：改名前的应用数据目录名，只用于一次性迁移。
const LEGACY_APP_ID: &str = "com.ciphercat.editor";
/// 新目录已存在时，先把它整体挪到这里再搬旧数据，避免两边数据互相覆盖。
const PRE_MIGRATION_SUFFIX: &str = ".pre-migration";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    migrate_legacy_app_data();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// 把 `LEGACY_APP_ID` 下的数据搬到 `APP_ID` 下，只在旧目录存在时动手。
///
/// 旧目录是唯一有用户数据的来源：新目录若已存在（例如新版本先启动过一次），
/// 先把新目录整体改名为 `<APP_ID>.pre-migration` 保留，再把旧目录搬正。
/// 失败只记录日志、不阻断启动，数据留在原处，下次启动会再试。
fn migrate_legacy_app_data() {
    for base in data_roots() {
        let old = base.join(LEGACY_APP_ID);
        let new = base.join(APP_ID);
        if !old.is_dir() {
            continue;
        }
        if new.exists() {
            let backup = base.join(format!("{APP_ID}{PRE_MIGRATION_SUFFIX}"));
            if backup.exists() {
                eprintln!(
                    "[migrate] skip: both {new_display} and {backup_display} exist",
                    new_display = new.display(),
                    backup_display = backup.display()
                );
                continue;
            }
            if let Err(err) = std::fs::rename(&new, &backup) {
                eprintln!(
                    "[migrate] park {} -> {} failed: {err}",
                    new.display(),
                    backup.display()
                );
                continue;
            }
            eprintln!(
                "[migrate] previous data kept at {}",
                backup.display()
            );
        }
        if let Err(err) = std::fs::rename(&old, &new) {
            eprintln!(
                "[migrate] move {} -> {} failed: {err}",
                old.display(),
                new.display()
            );
        } else {
            eprintln!(
                "[migrate] app data moved: {} -> {}",
                old.display(),
                new.display()
            );
        }
    }
}

/// 各平台的候选数据根目录：Linux 的 XDG data、macOS 的 Application Support、
/// Windows 的 Roaming（应用数据）与 Local（WebView2 配置）。
fn data_roots() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    #[cfg(target_os = "linux")]
    {
        match std::env::var_os("XDG_DATA_HOME") {
            Some(dir) => roots.push(PathBuf::from(dir)),
            None => {
                if let Some(home) = std::env::var_os("HOME") {
                    roots.push(PathBuf::from(home).join(".local/share"));
                }
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = std::env::var_os("HOME") {
            roots.push(PathBuf::from(home).join("Library/Application Support"));
        }
    }
    #[cfg(target_os = "windows")]
    {
        for key in ["APPDATA", "LOCALAPPDATA"] {
            if let Some(dir) = std::env::var_os(key) {
                roots.push(PathBuf::from(dir));
            }
        }
    }
    roots
}
