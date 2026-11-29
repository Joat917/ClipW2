use crate::cache::ClipboardCache;
use crate::i18n;
use crate::readers;
use crate::readers::is_non_global_format;
use crate::types::Output;
use crate::utils::{calculate_hash, category_order};
use std::time::Duration;
use tauri::ipc::Response;
use windows::Win32::Foundation::{GlobalFree, HANDLE};
use windows::Win32::System::DataExchange::*;
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};

unsafe fn open_clipboard_with_retry() -> bool {
    for _ in 0..5 {
        if OpenClipboard(None).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    false
}

#[tauri::command]
pub fn read_clipboard(
    cache: tauri::State<'_, ClipboardCache>,
) -> std::result::Result<String, String> {
    unsafe {
        if !open_clipboard_with_retry() {
            return Ok(serde_json::to_string(&serde_json::json!({
                "error": i18n::err_open_clipboard()
            }))
            .unwrap());
        }

        let mut results = Vec::new();
        let mut format_ids = Vec::new();
        let mut fmt = EnumClipboardFormats(0);
        while fmt != 0 {
            format_ids.push(fmt);
            fmt = EnumClipboardFormats(fmt);
        }

        if format_ids.is_empty() {
            CloseClipboard().ok();
            return Ok(serde_json::to_string(&Output { formats: vec![] }).unwrap());
        }

        let mut data_map = cache.data.lock().unwrap();
        let mut hash_map = cache.hashes.lock().unwrap();
        data_map.clear();
        hash_map.clear();

        for id in &format_ids {
            match readers::read_format(*id) {
                Ok((entry, raw_data)) => {
                    if let Some(data) = raw_data {
                        let hash = calculate_hash(&data);
                        hash_map.insert(*id, hash);
                        data_map.insert(*id, data);
                    }
                    results.push(entry);
                }
                Err(_) => {}
            }
        }
        drop(data_map);
        drop(hash_map);

        CloseClipboard().ok();

        results.sort_by(|a, b| {
            category_order(&a.category)
                .cmp(&category_order(&b.category))
                .then(a.format_id.cmp(&b.format_id))
        });

        Ok(serde_json::to_string(&Output { formats: results }).unwrap())
    }
}

#[tauri::command]
pub fn get_format_raw_data(
    format_id: u32,
    cache: tauri::State<'_, ClipboardCache>,
) -> std::result::Result<Response, String> {
    let data_map = cache.data.lock().unwrap();
    match data_map.get(&format_id) {
        Some(data) => Ok(Response::new(data.clone())),
        None => Err(i18n::err_format_data_unavailable(format_id)),
    }
}

#[tauri::command]
pub fn get_format_hash(
    format_id: u32,
    cache: tauri::State<'_, ClipboardCache>,
) -> std::result::Result<Option<String>, String> {
    let hash_map = cache.hashes.lock().unwrap();
    Ok(hash_map.get(&format_id).cloned())
}

#[tauri::command]
pub fn get_clipboard_hash() -> std::result::Result<String, String> {
    use windows::Win32::{Foundation::HGLOBAL, System::Memory::*};

    unsafe {
        if !open_clipboard_with_retry() {
            return Ok(String::new());
        }

        let mut hash_parts = Vec::new();
        let mut fmt = EnumClipboardFormats(0);
        while fmt != 0 {
            let size = if is_non_global_format(fmt) {
                0
            } else {
                GetClipboardData(fmt)
                    .ok()
                    .and_then(|h| {
                        if h.is_invalid() {
                            None
                        } else {
                            let hmem = HGLOBAL(h.0);
                            let size = GlobalSize(hmem);
                            if size == 0 { None } else { Some(size) }
                        }
                    })
                    .unwrap_or(0)
            };
            hash_parts.push(format!("{}:{}", fmt, size));
            fmt = EnumClipboardFormats(fmt);
        }

        CloseClipboard().ok();
        Ok(calculate_hash(hash_parts.join("|").as_bytes()))
    }
}

#[tauri::command]
pub fn clear_clipboard() -> std::result::Result<(), String> {
    unsafe {
        if !open_clipboard_with_retry() {
            return Err(i18n::err_open_clipboard());
        }
        let result = EmptyClipboard().map_err(|e| e.to_string());
        CloseClipboard().ok();
        result
    }
}

#[tauri::command]
pub fn clear_rich_format() -> std::result::Result<(), String> {
    unsafe {
        if !open_clipboard_with_retry() {
            return Err(i18n::err_open_clipboard());
        }
        let result = keep_plain_text_formats();
        CloseClipboard().ok();
        result
    }
}

unsafe fn keep_plain_text_formats() -> std::result::Result<(), String> {
    const PLAIN_FORMATS: [u32; 3] = [1, 7, 13];

    let mut plain_data: Vec<(u32, Vec<u8>)> = Vec::with_capacity(PLAIN_FORMATS.len());
    for id in PLAIN_FORMATS {
        let h = GetClipboardData(id).map_err(|_| i18n::err_missing_format(id))?;
        if h.is_invalid() {
            return Err(i18n::err_missing_format(id));
        }
        let data = readers::read_global_memory(h)
            .ok_or_else(|| i18n::err_read_format(id))?;
        plain_data.push((id, data));
    }

    EmptyClipboard().map_err(|e| e.to_string())?;
    for (id, data) in plain_data {
        set_clipboard_bytes(id, &data).map_err(|e| e.to_string())?;
    }
    Ok(())
}

unsafe fn set_clipboard_bytes(format: u32, data: &[u8]) -> windows::core::Result<()> {
    let hmem = GlobalAlloc(GMEM_MOVEABLE, data.len().max(1))?;
    let ptr = GlobalLock(hmem);
    if ptr.is_null() {
        GlobalFree(Some(hmem)).ok();
        return Err(windows::core::Error::from_win32());
    }
    std::ptr::copy_nonoverlapping(data.as_ptr(), ptr as *mut u8, data.len());
    GlobalUnlock(hmem).ok();
    SetClipboardData(format, Some(HANDLE(hmem.0)))?;
    Ok(())
}

#[tauri::command]
pub fn save_format_to_downloads(
    format_id: u32,
    cache: tauri::State<'_, ClipboardCache>,
) -> std::result::Result<String, String> {
    let data_map = cache.data.lock().unwrap();
    let data = data_map
        .get(&format_id)
        .ok_or_else(|| i18n::err_no_download_data(format_id))?;

    let (ext, bytes) = prepare_download(format_id, data);
    let dir = downloads_dir();
    std::fs::create_dir_all(&dir).map_err(i18n::err_create_dir)?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let path = dir.join(format!("clipboard-{}-{}.{}", stamp, format_id, ext));
    std::fs::write(&path, &bytes).map_err(i18n::err_write_file)?;
    Ok(path.to_string_lossy().to_string())
}

fn prepare_download(format_id: u32, data: &[u8]) -> (&'static str, Vec<u8>) {
    if format_id == 8 || format_id == 17 {
        if let Some(bmp) = dib_to_bmp(data) {
            return ("bmp", bmp);
        }
    }
    (sniff_extension(data), data.to_vec())
}

fn sniff_extension(data: &[u8]) -> &'static str {
    if data.len() >= 8 && &data[..8] == b"\x89PNG\r\n\x1a\n" {
        return "png";
    }
    if data.len() >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
        return "jpg";
    }
    if data.len() >= 6 && (&data[..6] == b"GIF87a" || &data[..6] == b"GIF89a") {
        return "gif";
    }
    if data.len() >= 2 && &data[..2] == b"BM" {
        return "bmp";
    }
    if data.len() >= 12 && &data[..4] == b"RIFF" {
        return match &data[8..12] {
            b"WAVE" => "wav",
            b"AVI " => "avi",
            b"WEBP" => "webp",
            _ => "riff",
        };
    }
    if data.len() >= 4 && &data[..4] == b"fLaC" {
        return "flac";
    }
    if data.len() >= 4 && &data[..4] == b"OggS" {
        return "ogg";
    }
    if data.len() >= 3 && &data[..3] == b"ID3" {
        return "mp3";
    }
    if data.len() >= 2 && data[0] == 0xFF && (data[1] & 0xE0) == 0xE0 {
        return "mp3";
    }
    if data.len() >= 5 && &data[..5] == b"%PDF-" {
        return "pdf";
    }
    "bin"
}

/// DIB / DIBv5 数据前补 BITMAPFILEHEADER，转成可直接打开的 BMP
fn dib_to_bmp(dib: &[u8]) -> Option<Vec<u8>> {
    if dib.len() < 40 {
        return None;
    }
    let header_size = u32::from_le_bytes([dib[0], dib[1], dib[2], dib[3]]) as usize;
    if !matches!(header_size, 40 | 52 | 56 | 108 | 124) {
        return None;
    }
    let bit_count = u16::from_le_bytes([dib[14], dib[15]]);
    let compression = u32::from_le_bytes([dib[16], dib[17], dib[18], dib[19]]) as usize;

    let mut extra = 0usize;
    if header_size == 40 {
        if bit_count <= 8 {
            let colors = if compression == 3 { 3 } else { 1usize << bit_count };
            extra = colors * 4;
        } else if compression == 3 {
            extra = 12;
        }
    }

    let pixel_offset = 14 + header_size + extra;
    let file_size = 14 + dib.len();
    let mut bmp = Vec::with_capacity(file_size);
    bmp.extend_from_slice(b"BM");
    bmp.extend_from_slice(&(file_size as u32).to_le_bytes());
    bmp.extend_from_slice(&[0, 0, 0, 0]);
    bmp.extend_from_slice(&(pixel_offset as u32).to_le_bytes());
    bmp.extend_from_slice(dib);
    Some(bmp)
}

fn downloads_dir() -> std::path::PathBuf {
    if let Some(profile) = std::env::var_os("USERPROFILE") {
        let base = std::path::PathBuf::from(profile);
        let downloads = base.join("Downloads");
        return if downloads.is_dir() { downloads } else { base };
    }
    std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."))
}

/// 用资源管理器定位路径
#[tauri::command]
pub fn open_in_explorer(path: String) -> std::result::Result<(), String> {
    let p = std::path::Path::new(&path);
    if !p.exists() {
        return Err(i18n::err_path_missing(&path));
    }
    let mut cmd = std::process::Command::new("explorer");
    if p.is_dir() {
        cmd.arg(&path);
    } else {
        cmd.arg(format!("/select,{}", path));
    }
    cmd.spawn().map_err(i18n::err_start_explorer)?;
    Ok(())
}
