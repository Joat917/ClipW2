import "./styles.css";
import { invoke } from "@tauri-apps/api/core";
import DOMPurify from "dompurify";
import { t } from "./i18n";

interface Entry {
  format_name: string;
  format_id: number;
  category: string;
  type_label: string;
  encoding?: string;
  description?: string;
  content?: string | string[];
  width?: number;
  height?: number;
  size?: number;
  preview?: string;
}

interface ClipboardData {
  formats: Entry[];
  error?: string;
}

interface CategoryConfig {
  label: string;
  color: string;
}

const CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  text:   { label: t.categoryText,   color: "green" },
  html:   { label: t.categoryHtml,   color: "blue" },
  rtf:    { label: t.categoryRtf,    color: "purple" },
  image:  { label: t.categoryImage,  color: "cyan" },
  files:  { label: t.categoryFiles,  color: "yellow" },
  binary: { label: t.categoryBinary, color: "red" },
  empty:  { label: t.categoryEmpty,  color: "gray" },
  error:  { label: t.categoryError,  color: "red" },
};

let activeFilter: string | null = null;
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let previousClipboardHash: string | null = null;

const PLAIN_TEXT_IDS = [1, 7, 13];

const ICONS = {
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V7Z"/><path d="M14 2v4a2 2 0 002 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>`,
  code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></svg>`,
  text: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 6H3"/><path d="M15 12H3"/><path d="M17 18H3"/></svg>`,
  richText: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>`,
  image: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 00-2.8 0L6 21"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 002-2V8a2 2 0 00-2-2h-7.9a2 2 0 01-1.7-.9L9.6 3.9A2 2 0 007.9 3H4a2 2 0 00-2 2v13a2 2 0 002 2Z"/></svg>`,
  binary: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="14" width="4" height="6" rx="2"/><rect x="6" y="4" width="4" height="6" rx="2"/><path d="M6 20h4"/><path d="M14 10h4"/><path d="M6 14h2v6"/><path d="M14 4h2v6"/></svg>`,
  empty: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/></svg>`,
  error: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.7 18-8-14a2 2 0 00-3.5 0l-8 14A2 2 0 004 21h16a2 2 0 001.7-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
  unknown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/><path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  eraser: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>`,
};

function getCategoryIcon(cat: string): string {
  switch (cat) {
    case "text": return ICONS.text;
    case "html": return ICONS.code;
    case "rtf": return ICONS.richText;
    case "image": return ICONS.image;
    case "files": return ICONS.folder;
    case "binary": return ICONS.binary;
    case "empty": return ICONS.empty;
    case "error": return ICONS.error;
    default: return ICONS.unknown;
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderCardContent(item: Entry): string {
  const cat = item.category || "unknown";

  if (cat === "html") {
    const source = typeof item.content === "string" ? item.content : (item.preview || "");
    const htmlIndex = source.search(/<html[\s>]/i);
    let displaySource: string;
    if (htmlIndex > 0) {
      const beforeHtml = source.slice(0, htmlIndex);
      const fromHtml = source.slice(htmlIndex);
      displaySource = `<span class="html-preamble">${escapeHtml(beforeHtml)}</span>${escapeHtml(fromHtml)}`;
    } else {
      displaySource = escapeHtml(source);
    }
    const previewContent = htmlIndex > 0 ? source.slice(htmlIndex) : source;
    const sanitizedPreview = DOMPurify.sanitize(previewContent, {
      USE_PROFILES: { html: true },
      ADD_ATTR: ['target']
    });
    return `<div class="html-card">
      <div class="html-toggle">
        <button class="html-toggle-btn" data-action="source">${t.htmlSource}</button>
        <button class="html-toggle-btn active" data-action="preview">${t.htmlPreview}</button>
      </div>
      <div class="html-source-pane" style="display:none">
        <div class="card-content html-content">${displaySource}</div>
      </div>
      <div class="html-preview-pane">
        <iframe class="html-preview-frame" sandbox srcdoc="${escapeHtml(sanitizedPreview)}"></iframe>
      </div>
      <div class="html-raw-data" style="display:none">${escapeHtml(sanitizedPreview)}</div>
    </div>`;
  }

  if (cat === "text" || cat === "rtf") {
    const text = typeof item.content === "string" ? item.content : (item.preview || "");
    return `<div class="card-content ${cat}-content">${escapeHtml(text)}</div>`;
  }

  if (cat === "image") {
    return `<div class="image-preview" data-format-id="${item.format_id}">
      <div class="image-loading">${t.imageLoading}</div>
    </div>`;
  }

  if (cat === "files") {
    const files = Array.isArray(item.content) ? item.content : [];
    return `<div class="list-header">${t.fileCount(files.length)}</div>
    <ul class="file-list">${files.map((f) =>
      `<li><span class="file-icon">${ICONS.file}</span><span>${escapeHtml(f)}</span></li>`
    ).join("")}</ul>`;
  }

  if (cat === "binary") {
    return `<div class="card-content binary-content">${item.preview || t.binaryDataPlaceholder}</div>`;
  }

  if (cat === "empty") {
    return `<div class="card-content empty-content">${t.noDataPlaceholder}</div>`;
  }

  if (cat === "error") {
    return `<div class="card-content error-content">${escapeHtml(item.preview || t.errorPlaceholder)}</div>`;
  }

  return `<div class="card-content">${escapeHtml(item.preview || "")}</div>`;
}

function renderCardActions(item: Entry, canStrip: boolean): string {
  const cat = item.category || "unknown";

  if (cat === "text" && PLAIN_TEXT_IDS.includes(item.format_id)) {
    return `<button class="card-action" data-action="clear" title="${t.actionClear}">${ICONS.trash}</button>`;
  }
  if (cat === "html" || cat === "rtf" || cat === "text") {
    if (!canStrip) return "";
    return `<button class="card-action" data-action="strip" title="${t.actionStrip}">${ICONS.eraser}</button>`;
  }
  if (cat === "image" || cat === "binary") {
    if (item.format_id === 2 || item.format_id === 14) return "";
    return `<button class="card-action" data-action="download" title="${t.actionDownload}">${ICONS.download}</button>`;
  }
  if (cat === "files") {
    const files = Array.isArray(item.content) ? item.content : [];
    if (files.length === 0) return "";
    const title = files.length > 1 ? t.actionOpenFirst : t.actionOpen;
    return `<button class="card-action" data-action="open" data-path="${escapeHtml(files[0])}" title="${title}">${ICONS.folder}</button>`;
  }
  return "";
}

function renderCard(item: Entry, canStrip: boolean): string {
  const cat = item.category || "unknown";
  const cfg = CATEGORY_CONFIG[cat] || { label: cat.toUpperCase(), color: "gray" };
  const contentHtml = renderCardContent(item);

  const metaItems: string[] = [];
  if (item.type_label) {
    metaItems.push(`<div class="meta-item"><span class="meta-label">${t.metaType}</span><span class="meta-value">${escapeHtml(item.type_label)}</span></div>`);
  }
  if (item.encoding) {
    metaItems.push(`<div class="meta-item"><span class="meta-label">${t.metaEncoding}</span><span class="meta-value">${escapeHtml(item.encoding)}</span></div>`);
  }
  if (item.size != null) {
    metaItems.push(`<div class="meta-item"><span class="meta-label">${t.metaSize}</span><span class="meta-value">${formatSize(item.size)}</span></div>`);
  }
  if (item.width && item.height) {
    metaItems.push(`<div class="meta-item"><span class="meta-label">${t.metaDimensions}</span><span class="meta-value">${item.width} × ${item.height} px</span></div>`);
  }

  const descAttr = item.description ? ` title="${escapeHtml(item.description)}"` : "";
  const actionsHtml = renderCardActions(item, canStrip);

  return `<div class="card" data-format-id="${item.format_id}">
    <div class="card-header"${descAttr}>
      <div class="card-header-left">
        <div class="card-icon icon-${cfg.color}">${getCategoryIcon(cat)}</div>
        <div>
          <div class="card-title">${escapeHtml(item.format_name || t.unknownFormat)}</div>
          <div class="card-format">${t.formatId(item.format_id)}</div>
        </div>
      </div>
      <div class="card-header-right">
        ${actionsHtml}
        <span class="card-badge badge-${cfg.color}">${cfg.label}</span>
      </div>
    </div>
    <div class="card-body">
      ${metaItems.length > 0 ? `<div class="card-meta">${metaItems.join("")}</div>` : ""}
      ${contentHtml}
    </div>
  </div>`;
}

function renderStats(formats: Entry[]): void {
  const grouped: Record<string, number> = {};
  for (const f of formats) {
    const cat = f.category || "unknown";
    grouped[cat] = (grouped[cat] || 0) + 1;
  }

  const chips: string[] = [];
  for (const [cat, count] of Object.entries(grouped)) {
    const cfg = CATEGORY_CONFIG[cat] || { label: cat.toUpperCase(), color: "gray" };
    const active = activeFilter === cat ? " active" : "";
    chips.push(`<div class="stat-chip${active}" data-category="${cat}">
      <span class="dot" style="background: var(--${cfg.color})"></span>
      <span>${count} ${cfg.label}</span>
    </div>`);
  }

  document.getElementById("stats")!.innerHTML = chips.join("");
}

function renderContent(data: ClipboardData): void {
  const container = document.getElementById("content")!;

  if (data.error) {
    renderStats([]);
    container.innerHTML = `<div class="error-state">${escapeHtml(t.errorState(data.error))}</div>`;
    return;
  }

  const formats = data.formats || [];

  renderStats(formats);

  if (formats.length === 0) {
    activeFilter = null;
    container.innerHTML = `<div class="empty-state"><p>${t.emptyClipboard}</p></div>`;
    return;
  }

  if (activeFilter && !formats.some((f) => f.category === activeFilter)) {
    activeFilter = null;
  }

  const canStrip = PLAIN_TEXT_IDS.every((id) =>
    formats.some((f) => f.format_id === id)
  );

  const filtered = activeFilter
    ? formats.filter((f) => f.category === activeFilter)
    : formats;

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>${t.noMatchingFormats}</p></div>`;
    return;
  }

  container.innerHTML = `<div class="cards">${filtered.map((f) => renderCard(f, canStrip)).join("")}</div>`;

  container.querySelectorAll(".image-preview[data-format-id]").forEach((el) => {
    const formatId = Number((el as HTMLElement).dataset.formatId);
    if (formatId) {
      loadImagePreview(el as HTMLElement, formatId);
    }
  });
}

async function loadImagePreview(container: HTMLElement, formatId: number): Promise<void> {
  const loading = container.querySelector(".image-loading");
  
  if (formatId === 2) {
    if (loading) loading.textContent = t.imageGdiHandle;
    return;
  }

  if (loading) loading.textContent = t.imageLoading;
  
  try {
    const buffer = await invoke<ArrayBuffer>("get_format_raw_data", { formatId });
    const bytes = new Uint8Array(buffer);
    
    let blob: Blob;
    if (formatId === 8 || formatId === 17) {
      const bmp = buildBmpFromDib(bytes);
      if (!bmp) {
        if (loading) loading.textContent = t.imageDibUnsupported;
        return;
      }
      blob = new Blob([bmp.buffer as ArrayBuffer], { type: "image/bmp" });
    } else {
      const mime = detectImageMime(bytes);
      if (!mime) {
        if (loading) loading.textContent = t.imageUnknownFormat;
        return;
      }
      blob = new Blob([bytes], { type: mime });
    }

    const url = URL.createObjectURL(blob);
    container.innerHTML = `<img src="${url}" alt="Preview">`;
  } catch (e) {
    if (loading) loading.textContent = t.imageLoadFailed(e);
  }
}

function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 8) return null;
  
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
    return "image/png";
  }
  
  // JPEG: FF D8 FF
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
    return "image/jpeg";
  }
  
  // GIF: 47 49 46 38
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return "image/gif";
  }
  
  // BMP: 42 4D
  if (bytes[0] === 0x42 && bytes[1] === 0x4D) {
    return "image/bmp";
  }
  
  return null;
}

function buildBmpFromDib(dib: Uint8Array): Uint8Array | null {
  if (dib.length < 40) return null;

  const headerSize = dib[0] | (dib[1] << 8) | (dib[2] << 16) | (dib[3] << 24);
  if (headerSize !== 40 && headerSize !== 124) return null;

  const bitCount = dib[14] | (dib[15] << 8);
  const compression = dib[16] | (dib[17] << 8) | (dib[18] << 16) | (dib[19] << 24);

  let colorTableSize = 0;
  if (headerSize === 40) {
    if (bitCount <= 8) {
      const numColors = compression === 3 ? 3 : (1 << bitCount);
      colorTableSize = numColors * 4;
    } else if (bitCount === 16 || bitCount === 32) {
      if (compression === 3) colorTableSize = 12;
    }
  }

  const pixelOffset = 14 + headerSize + colorTableSize;
  const fileSize = 14 + dib.length;

  const bmp = new Uint8Array(fileSize);
  bmp[0] = 0x42; bmp[1] = 0x4d;
  bmp[2] = fileSize & 0xff;
  bmp[3] = (fileSize >> 8) & 0xff;
  bmp[4] = (fileSize >> 16) & 0xff;
  bmp[5] = (fileSize >> 24) & 0xff;
  bmp[10] = pixelOffset & 0xff;
  bmp[11] = (pixelOffset >> 8) & 0xff;
  bmp[12] = (pixelOffset >> 16) & 0xff;
  bmp[13] = (pixelOffset >> 24) & 0xff;
  bmp.set(dib, 14);

  return bmp;
}

async function loadClipboard(manualRefresh = false): Promise<void> {
  const btn = document.getElementById("refresh-btn")!;
  btn.classList.add("loading");

  try {
    const currentHash = await invoke<string>("get_clipboard_hash");
    
    if (!manualRefresh && currentHash === previousClipboardHash) {
      btn.classList.remove("loading");
      return;
    }
    
    previousClipboardHash = currentHash;
    
    const jsonStr = await invoke<string>("read_clipboard");
    const data: ClipboardData = JSON.parse(jsonStr);
    renderContent(data);
  } catch (e) {
    document.getElementById("content")!.innerHTML =
      `<div class="error-state">${escapeHtml(t.loadFailed(e))}</div>`;
  } finally {
    btn.classList.remove("loading");
  }
}

function setFilter(category: string): void {
  activeFilter = activeFilter === category ? null : category;
  previousClipboardHash = null;
  loadClipboard();
}

function handleHtmlToggle(btn: HTMLElement): void {
  const card = btn.closest(".html-card");
  if (!card) return;

  const action = btn.dataset.action;
  const buttons = card.querySelectorAll(".html-toggle-btn");
  const sourcePane = card.querySelector(".html-source-pane") as HTMLElement;
  const previewPane = card.querySelector(".html-preview-pane") as HTMLElement;
  if (!sourcePane || !previewPane) return;

  buttons.forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");

  if (action === "preview") {
    sourcePane.style.display = "none";
    previewPane.style.display = "";
  } else {
    sourcePane.style.display = "";
    previewPane.style.display = "none";
  }
}

let toastElement: HTMLDivElement | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function showToast(message: string): void {
  if (!toastElement) {
    toastElement = document.createElement("div");
    toastElement.className = "toast";
    document.body.appendChild(toastElement);
  }
  toastElement.textContent = message;
  toastElement.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement?.classList.remove("show"), 3000);
}

async function handleClearClipboard(): Promise<void> {
  try {
    await invoke("clear_clipboard");
    await loadClipboard(true);
  } catch (e) {
    showToast(t.toastFailed(e));
  }
}

async function handleCardAction(btn: HTMLElement): Promise<void> {
  const card = btn.closest(".card") as HTMLElement | null;
  if (!card) return;

  const formatId = Number(card.dataset.formatId);
  const action = btn.dataset.action;
  btn.classList.add("busy");

  try {
    switch (action) {
      case "clear":
        await invoke("clear_clipboard");
        await loadClipboard(true);
        break;
      case "strip":
        await invoke("clear_rich_format");
        showToast(t.toastStripped);
        await loadClipboard(true);
        break;
      case "download": {
        const path = await invoke<string>("save_format_to_downloads", { formatId });
        showToast(t.toastSaved(path));
        break;
      }
      case "open":
        await invoke("open_in_explorer", { path: btn.dataset.path });
        break;
    }
  } catch (e) {
    showToast(t.toastFailed(e));
  } finally {
    btn.classList.remove("busy");
  }
}

function applyStaticI18n(): void {
  document.title = t.appTitle;

  const appTitle = document.getElementById("app-title");
  if (appTitle) appTitle.textContent = t.appTitle;

  const setTooltip = (id: string, label: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.setAttribute("title", label);
    el.setAttribute("aria-label", label);
  };
  setTooltip("theme-toggle", t.themeTooltip);
  setTooltip("clear-btn", t.clearClipboardTooltip);
  setTooltip("refresh-btn", t.refreshTooltip);

  const autoRefreshLabel = document.getElementById("auto-refresh-label");
  if (autoRefreshLabel) autoRefreshLabel.textContent = t.autoRefreshLabel;
}

window.addEventListener("DOMContentLoaded", () => {
  applyStaticI18n();

  const refreshBtn = document.getElementById("refresh-btn")!;
  const autoRefreshCb = document.getElementById("auto-refresh") as HTMLInputElement;
  const themeToggle = document.getElementById("theme-toggle")!;

  const savedTheme = localStorage.getItem("theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);

  autoRefreshCb.checked = localStorage.getItem("auto-refresh") !== "false";

  themeToggle.addEventListener("click", () => {
    const currentTheme = document.documentElement.getAttribute("data-theme") || "dark";
    const newTheme = currentTheme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", newTheme);
    localStorage.setItem("theme", newTheme);
  });

  refreshBtn.addEventListener("click", () => loadClipboard(true));

  document.getElementById("clear-btn")!.addEventListener("click", () => {
    void handleClearClipboard();
  });

  const updateAutoRefresh = () => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    if (autoRefreshCb.checked) {
      refreshTimer = setInterval(() => loadClipboard(), 2000);
    }
  };

  autoRefreshCb.addEventListener("change", () => {
    localStorage.setItem("auto-refresh", String(autoRefreshCb.checked));
    updateAutoRefresh();
  });
  updateAutoRefresh();

  document.getElementById("stats")!.addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest(".stat-chip") as HTMLElement | null;
    if (chip?.dataset.category) {
      setFilter(chip.dataset.category);
    }
  });

  document.getElementById("content")!.addEventListener("click", (e) => {
    const actionBtn = (e.target as HTMLElement).closest(".card-action") as HTMLElement | null;
    if (actionBtn) {
      void handleCardAction(actionBtn);
      return;
    }
    const toggleBtn = (e.target as HTMLElement).closest(".html-toggle-btn") as HTMLElement | null;
    if (toggleBtn) {
      handleHtmlToggle(toggleBtn);
    }
  });

  loadClipboard();
});
