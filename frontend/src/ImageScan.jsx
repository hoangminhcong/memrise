import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { entryIdentity, parsePastedEntry, parsePhotoEntry } from "./vocabulary";

export { entryIdentity };

async function preparePhoto(file) {
  if (!window.createImageBitmap) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1500 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);

    // High-contrast grayscale + blank margin auto-crop for crisp handwriting/print OCR
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const hist = new Uint32Array(256);
    const gray = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      gray[p] = lum;
      hist[lum]++;
    }
    const totalPixels = w * h;
    const lowTarget = Math.floor(totalPixels * 0.015);
    const highTarget = Math.floor(totalPixels * 0.92);
    let acc = 0,
      low = 0,
      high = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= lowTarget) {
        low = v;
        break;
      }
    }
    acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= highTarget) {
        high = v;
        break;
      }
    }
    const span = Math.max(24, high - low);
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const stretched = Math.max(
        0,
        Math.min(255, Math.round(((v - low) * 255) / span)),
      );
      lut[v] = stretched > 218 ? 255 : stretched;
    }

    const rowDark = new Uint32Array(h);
    const colDark = new Uint32Array(w);
    for (let y = 0; y < h; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x++) {
        const mapped = lut[gray[rowOffset + x]];
        const idx = (rowOffset + x) * 4;
        data[idx] = mapped;
        data[idx + 1] = mapped;
        data[idx + 2] = mapped;
        if (mapped < 170) {
          rowDark[y]++;
          colDark[x]++;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const minRowInk = Math.max(2, Math.floor(w * 0.008));
    const minColInk = Math.max(2, Math.floor(h * 0.008));
    let top = 0,
      bottom = h - 1,
      left = 0,
      right = w - 1;
    while (top < bottom && rowDark[top] < minRowInk) top++;
    while (bottom > top && rowDark[bottom] < minRowInk) bottom--;
    while (left < right && colDark[left] < minColInk) left++;
    while (right > left && colDark[right] < minColInk) right--;

    const padX = Math.round(w * 0.02);
    const padY = Math.round(h * 0.02);
    const cropX = Math.max(0, left - padX);
    const cropY = Math.max(0, top - padY);
    const cropW = Math.min(w - cropX, right - left + 1 + padX * 2);
    const cropH = Math.min(h - cropY, bottom - top + 1 + padY * 2);
    const useCrop = cropW >= w * 0.35 && cropH >= h * 0.2;

    let targetCanvas = canvas;
    if (useCrop && (cropW < w || cropH < h)) {
      const out = document.createElement("canvas");
      out.width = cropW;
      out.height = cropH;
      const octx = out.getContext("2d");
      octx.fillStyle = "white";
      octx.fillRect(0, 0, cropW, cropH);
      octx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
      targetCanvas = out;
    }

    const jpeg = await new Promise((resolve) =>
      targetCanvas.toBlob(resolve, "image/jpeg", 0.8),
    );
    if (!jpeg || (scale === 1 && jpeg.size >= file.size)) return file;
    return new File([jpeg], "vocabulary.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

function dedupeEntries(entries) {
  const seen = new Set();
  const out = [];
  for (const item of entries) {
    if (!item?.en?.trim() || !item?.vi?.trim()) continue;
    const key = entryIdentity(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export default function ImageScan({ busy, scanning, setScanning, add }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [retryFile, setRetryFile] = useState(null);
  const [draft, setDraft] = useState("");
  const [pasteError, setPasteError] = useState("");
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function scan(file) {
    if (!file || pending.current) return;
    setMessage("");
    setError("");
    setRetryFile(null);
    if (file.size > 24 * 1024 * 1024) {
      setError("Ảnh quá 24 MB. Hãy cắt ảnh hoặc chọn tệp nhỏ hơn.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setScanning(true);
    try {
      const data = new FormData();
      const photo = await preparePhoto(file);
      if (photo.size > 8 * 1024 * 1024) {
        throw new Error(
          "Ảnh vẫn quá 8 MB sau khi nén. Hãy cắt sát danh sách từ.",
        );
      }
      data.append("file", photo);
      const words = await api("/import/image", data, controller.signal);
      const clean = dedupeEntries(words || []);
      add(clean);
      const kb = Math.max(1, Math.round(photo.size / 1024));
      setMessage(
        `AI đã đọc ${clean.length} từ (${kb} KB). Bạn có thể sửa danh sách bên dưới trước khi lưu.`,
      );
    } catch (ex) {
      if (!controller.signal.aborted) {
        setError(ex.message);
        setRetryFile(file);
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setScanning(false);
    }
  }

  function addDraft() {
    const lines = draft
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const entries = [];
    for (const [index, line] of lines.entries()) {
      const entry = parsePastedEntry(line) || parsePhotoEntry(line);
      if (!entry) {
        setPasteError(
          `Kiểm tra dòng ${index + 1}. Dùng dạng “word (n) nghĩa”, “A = B (v) nghĩa” hoặc dấu hai chấm / Tab.`,
        );
        return;
      }
      entries.push(entry);
    }
    const merged = dedupeEntries(entries);
    if (!merged.length) return;
    add(merged);
    setDraft("");
    setError("");
    setRetryFile(null);
    setPasteError("");
    setMessage(
      `Đã đọc ${merged.length} từ. Kiểm tra danh sách bên dưới trước khi lưu.`,
    );
  }

  return (
    <section className="scan-box" aria-label="Quét ảnh từ vựng">
      <label htmlFor="vocab-photo">Nhập từ vựng từ ảnh (AI)</label>
      <p>
        Chọn ảnh vở hoặc sách (JPG, PNG, WebP). Hệ thống tự cắt lề, tăng tương
        phản, nén nhẹ và dùng AI tách từ tiếng Anh, từ đồng nghĩa (A = B = C),
        từ loại, nghĩa tiếng Việt &amp; phiên âm IPA.
      </p>
      <input
        id="vocab-photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const file = event.target.files[0];
          event.target.value = "";
          if (file) scan(file);
        }}
        disabled={busy || scanning}
      />
      <div role="status">
        {scanning ? "Đang nén ảnh và đọc từ vựng bằng AI…" : message}
      </div>
      {error && <p role="alert">{error}</p>}
      {retryFile && (
        <button
          type="button"
          disabled={busy || scanning}
          onClick={() => scan(retryFile)}
        >
          Thử lại với ảnh {retryFile.name}
        </button>
      )}
      <details className="paste-words">
        <summary>Dán danh sách từ</summary>
        <label>
          Mỗi dòng dùng dạng “take a break = relax (v) nghỉ ngơi”, “peer (n) bạn
          cùng trang lứa” hoặc ngăn cách bằng dấu hai chấm / Tab.
          <textarea
            rows={4}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setPasteError("");
            }}
          />
        </label>
        {pasteError && <p role="alert">{pasteError}</p>}
        <button
          type="button"
          disabled={busy || scanning || !draft.trim()}
          onClick={addDraft}
        >
          Đọc danh sách
        </button>
      </details>
    </section>
  );
}
