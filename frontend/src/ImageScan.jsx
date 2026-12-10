import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";

export function entryIdentity(word) {
  return JSON.stringify([
    word.en.trim().toLowerCase(),
    word.vi.trim().toLowerCase(),
  ]);
}

async function preparePhoto(file) {
  if (!window.createImageBitmap) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 256 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!jpeg || (scale === 1 && jpeg.size >= file.size)) return file;
    return new File([jpeg], "vocabulary.jpg", { type: "image/jpeg" });
  } finally { bitmap.close(); }
}

export default function ImageScan({ busy, scanning, setScanning, add }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function scan(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || pending.current) return;
    setMessage("");
    setError("");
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
      if (photo.size > 8 * 1024 * 1024) throw new Error("Ảnh vẫn quá 8 MB sau khi nén. Hãy cắt sát danh sách từ.");
      data.append("file", photo);
      const words = await api("/import/image", data, controller.signal);
      add(words);
      setMessage(
        "AI đã đọc " +
          words.length +
          " mục. Bạn có thể sửa danh sách bên dưới trước khi lưu. Các mục trùng từ và nghĩa được bỏ qua.",
      );
    } catch (ex) {
      if (!controller.signal.aborted) setError(ex.message);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setScanning(false);
    }
  }
  return (
    <section className="scan-box" aria-label="Quét ảnh từ vựng">
      <label htmlFor="vocab-photo">Nhập từ vựng bằng AI</label>
      <p>
        Chọn ảnh JPG, PNG hoặc WebP. Cắt sát phần từ vựng để dễ đọc chữ nhỏ.
        Ảnh lớn được thu nhỏ trước khi gửi tới Gemini hoặc Groq.
      </p>
      <input
        id="vocab-photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={scan}
        disabled={busy || scanning}
      />
      <div role="status">{scanning ? "Đang đọc từ trong ảnh…" : message}</div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
