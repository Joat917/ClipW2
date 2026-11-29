const zh = {
  appTitle: "Clipboard Viewer",

  // 顶部栏
  themeTooltip: "切换主题",
  autoRefreshLabel: "自动刷新",
  clearClipboardTooltip: "清空剪贴板",
  refreshTooltip: "刷新",

  // 分类徽标
  categoryText: "TEXT",
  categoryHtml: "HTML",
  categoryRtf: "RICH TEXT",
  categoryImage: "IMAGE",
  categoryFiles: "FILES",
  categoryBinary: "BINARY",
  categoryEmpty: "EMPTY",
  categoryError: "ERROR",

  // 卡片
  unknownFormat: "Unknown",
  formatId: (id: number) => `ID: ${id}`,
  metaType: "Type:",
  metaEncoding: "Encoding:",
  metaSize: "Size:",
  metaDimensions: "Dimensions:",

  // 卡片操作按钮
  actionClear: "清空剪贴板",
  actionStrip: "清除格式",
  actionDownload: "下载到下载目录",
  actionOpen: "在资源管理器中打开",
  actionOpenFirst: "在资源管理器中打开首个文件",

  // HTML 卡片
  htmlSource: "源码",
  htmlPreview: "预览",

  // 内容占位
  fileCount: (n: number) => `${n} 个文件`,
  emptyClipboard: "剪贴板为空",
  noMatchingFormats: "没有匹配的格式",
  binaryDataPlaceholder: "(binary data)",
  noDataPlaceholder: "(no data)",
  errorPlaceholder: "(error)",

  // 图片加载
  imageLoading: "加载中...",
  imageGdiHandle: "GDI 位图句柄，无法显示",
  imageDibUnsupported: "DIB 数据无法渲染",
  imageUnknownFormat: "无法识别的图片格式",
  imageLoadFailed: (e: unknown) => `加载失败: ${String(e)}`,

  // 操作提示
  toastStripped: "已保留纯文本，其他格式已清除",
  toastSaved: (path: string) => `已保存: ${path}`,
  toastFailed: (e: unknown) => `操作失败: ${String(e)}`,

  // 错误
  errorState: (msg: string) => `Error: ${msg}`,
  loadFailed: (e: unknown) => `加载失败: ${String(e)}`,
};

type Strings = typeof zh;

const en: Strings = {
  appTitle: "Clipboard Viewer",

  // 顶部栏
  themeTooltip: "Toggle theme",
  autoRefreshLabel: "Auto refresh",
  clearClipboardTooltip: "Clear clipboard",
  refreshTooltip: "Refresh",

  // 分类徽标
  categoryText: "TEXT",
  categoryHtml: "HTML",
  categoryRtf: "RICH TEXT",
  categoryImage: "IMAGE",
  categoryFiles: "FILES",
  categoryBinary: "BINARY",
  categoryEmpty: "EMPTY",
  categoryError: "ERROR",

  // 卡片
  unknownFormat: "Unknown",
  formatId: (id: number) => `ID: ${id}`,
  metaType: "Type:",
  metaEncoding: "Encoding:",
  metaSize: "Size:",
  metaDimensions: "Dimensions:",

  // 卡片操作按钮
  actionClear: "Clear clipboard",
  actionStrip: "Clear formatting",
  actionDownload: "Download to Downloads",
  actionOpen: "Show in File Explorer",
  actionOpenFirst: "Show first file in File Explorer",

  // HTML 卡片
  htmlSource: "Source",
  htmlPreview: "Preview",

  // 内容占位
  fileCount: (n: number) => (n === 1 ? "1 file" : `${n} files`),
  emptyClipboard: "Clipboard is empty",
  noMatchingFormats: "No matching formats",
  binaryDataPlaceholder: "(binary data)",
  noDataPlaceholder: "(no data)",
  errorPlaceholder: "(error)",

  // 图片加载
  imageLoading: "Loading...",
  imageGdiHandle: "GDI bitmap handle, cannot display",
  imageDibUnsupported: "Unsupported DIB data",
  imageUnknownFormat: "Unrecognized image format",
  imageLoadFailed: (e: unknown) => `Load failed: ${String(e)}`,

  // 操作提示
  toastStripped: "Plain text kept, other formats cleared",
  toastSaved: (path: string) => `Saved to ${path}`,
  toastFailed: (e: unknown) => `Operation failed: ${String(e)}`,

  // 错误
  errorState: (msg: string) => `Error: ${msg}`,
  loadFailed: (e: unknown) => `Load failed: ${String(e)}`,
};

const preferredLanguage = (
  navigator.languages?.[0] ??
  navigator.language ??
  ""
).toLowerCase();

export const t: Strings = preferredLanguage.startsWith("zh") ? zh : en;
