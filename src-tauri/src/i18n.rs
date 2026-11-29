use std::sync::OnceLock;
use windows::Win32::Globalization::GetUserDefaultUILanguage;

pub fn is_zh() -> bool {
    static ZH: OnceLock<bool> = OnceLock::new();
    *ZH.get_or_init(|| unsafe { (GetUserDefaultUILanguage() & 0xFF) == 0x04 })
}

fn pick(zh: &'static str, en: &'static str) -> &'static str {
    if is_zh() {
        zh
    } else {
        en
    }
}

// ---------- 格式描述 ----------

pub fn format_description(id: u32) -> Option<&'static str> {
    let desc = match id {
        1 => pick(
            "ANSI 编码文本，CR-LF 换行，null 结尾",
            "ANSI-encoded text, CR-LF line endings, null-terminated",
        ),
        2 => pick("设备相关位图 (HBITMAP)", "Device-dependent bitmap (HBITMAP)"),
        3 => pick("旧式 GDI 图元文件", "Legacy GDI metafile"),
        4 => pick(
            "Microsoft 符号链接格式，ASCII 文本，用于 Excel 数据交换",
            "Microsoft Symbolic Link format, ASCII text, for Excel data exchange",
        ),
        5 => pick(
            "数据交换格式，ASCII 文本，用于电子表格数据",
            "Data Interchange Format, ASCII text, for spreadsheet data",
        ),
        6 => pick("TIFF 图片格式", "TIFF image format"),
        7 => pick("OEM 编码文本，CR-LF 换行", "OEM-encoded text, CR-LF line endings"),
        8 => pick("设备无关位图 (DIB)", "Device-independent bitmap (DIB)"),
        9 => pick("颜色调色板", "Color palette"),
        10 => pick("手写笔输入数据", "Pen input data"),
        11 => pick("RIFF 音频数据", "RIFF audio data"),
        12 => pick("WAVE 音频格式", "WAVE audio format"),
        13 => pick("UTF-16LE 编码文本", "UTF-16LE encoded text"),
        14 => pick("增强型图元文件 (EMF)", "Enhanced metafile (EMF)"),
        15 => pick("拖放文件列表 (HDROP)", "Drag-and-drop file list (HDROP)"),
        16 => pick("区域设置标识符 (LCID)", "Locale identifier (LCID)"),
        17 => pick("设备无关位图 v5 (DIBv5)", "Device-independent bitmap v5 (DIBv5)"),
        _ => return None,
    };
    Some(desc)
}

// ---------- 类型标签 ----------

pub fn label_empty() -> &'static str {
    pick("空", "Empty")
}

pub fn label_plain_ansi() -> &'static str {
    pick("纯文本 (ANSI)", "Plain text (ANSI)")
}

pub fn label_sylk() -> &'static str {
    pick("SYLK (符号链接)", "SYLK (symbolic link)")
}

pub fn label_dif() -> &'static str {
    pick("DIF (数据交换)", "DIF (data interchange)")
}

pub fn label_plain_oem() -> &'static str {
    pick("纯文本 (OEM)", "Plain text (OEM)")
}

pub fn label_plain_unicode() -> &'static str {
    pick("纯文本 (Unicode)", "Plain text (Unicode)")
}

pub fn label_dib() -> &'static str {
    pick("DIB (设备无关位图)", "DIB (device-independent bitmap)")
}

pub fn label_dibv5() -> &'static str {
    pick(
        "DIBv5 (设备无关位图 v5)",
        "DIBv5 (device-independent bitmap v5)",
    )
}

pub fn label_bitmap() -> &'static str {
    pick(
        "CF_BITMAP (GDI 位图句柄)",
        "CF_BITMAP (GDI bitmap handle)",
    )
}

pub fn label_emf() -> &'static str {
    pick("增强型图元文件 (EMF)", "Enhanced metafile (EMF)")
}

pub fn label_file_list() -> &'static str {
    pick("文件列表 (HDROP)", "File list (HDROP)")
}

pub fn label_text(hint: &str) -> String {
    format!("{} ({})", pick("文本", "Text"), hint)
}

pub fn label_binary(hint: &str) -> String {
    format!("{} ({})", pick("二进制", "Binary"), hint)
}

pub fn label_png(hint: &str) -> String {
    format!("PNG ({})", hint)
}

// ---------- 预览文案 ----------

pub fn preview_no_data() -> &'static str {
    pick("(无数据)", "(no data)")
}

pub fn preview_empty() -> &'static str {
    pick("(空)", "(empty)")
}

pub fn preview_emf() -> &'static str {
    pick("(EMF 数据)", "(EMF data)")
}

pub fn preview_insufficient_data() -> &'static str {
    pick("(数据不足)", "(insufficient data)")
}

pub fn preview_png(bytes: usize) -> String {
    if is_zh() {
        format!("PNG, {} 字节", bytes)
    } else {
        format!("PNG, {} bytes", bytes)
    }
}

pub fn preview_file_count(count: usize, joined: &str) -> String {
    if count == 0 {
        return pick("0 个文件", "0 files").to_string();
    }
    if is_zh() {
        format!("{} 个文件: {}", count, joined)
    } else {
        format!("{} files: {}", count, joined)
    }
}

pub fn preview_more_bytes(bytes: usize) -> String {
    if is_zh() {
        format!("还有 {} 字节", bytes)
    } else {
        format!("{} more bytes", bytes)
    }
}

// ---------- 错误与提示 ----------

pub fn err_open_clipboard() -> String {
    pick(
        "无法打开剪贴板，可能被其他程序占用",
        "Cannot open clipboard; it may be in use by another program",
    )
    .to_string()
}

pub fn err_missing_format(id: u32) -> String {
    if is_zh() {
        format!("剪贴板缺少格式 #{}", id)
    } else {
        format!("Clipboard is missing format #{}", id)
    }
}

pub fn err_read_format(id: u32) -> String {
    if is_zh() {
        format!("无法读取格式 #{} 的数据", id)
    } else {
        format!("Cannot read data of format #{}", id)
    }
}

pub fn err_format_data_unavailable(id: u32) -> String {
    if is_zh() {
        format!("格式 #{} 的数据不可用", id)
    } else {
        format!("Data for format #{} is unavailable", id)
    }
}

pub fn err_no_download_data(id: u32) -> String {
    if is_zh() {
        format!("格式 #{} 没有可保存的数据", id)
    } else {
        format!("No data to save for format #{}", id)
    }
}

pub fn err_create_dir(e: impl std::fmt::Display) -> String {
    if is_zh() {
        format!("无法创建下载目录: {}", e)
    } else {
        format!("Cannot create download directory: {}", e)
    }
}

pub fn err_write_file(e: impl std::fmt::Display) -> String {
    if is_zh() {
        format!("写入文件失败: {}", e)
    } else {
        format!("Failed to write file: {}", e)
    }
}

pub fn err_path_missing(path: &str) -> String {
    if is_zh() {
        format!("路径不存在: {}", path)
    } else {
        format!("Path does not exist: {}", path)
    }
}

pub fn err_start_explorer(e: impl std::fmt::Display) -> String {
    if is_zh() {
        format!("无法启动资源管理器: {}", e)
    } else {
        format!("Cannot start File Explorer: {}", e)
    }
}
