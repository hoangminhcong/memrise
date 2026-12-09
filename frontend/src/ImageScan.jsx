import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";

export function entryIdentity(word) {
  return JSON.stringify([
    word.en.trim().toLowerCase(),
    word.vi.trim().toLowerCase(),
  ]);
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
    if (file.size > 8 * 1024 * 1024) {
      setError("Ảnh quá 8 MB. Hãy cắt ảnh hoặc chọn tệp nhỏ hơn.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setScanning(true);
    try {
      const data = new FormData();
      data.append("file", file);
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
        Chọn ảnh danh sách từ viết tay hoặc in để gửi cho Gemini. Hỗ trợ JPG,
        PNG và WebP đến 8 MB.
      </p>
      <input
        id="vocab-photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={scan}
        disabled={busy || scanning}
      />
      <div role="status">{scanning ? "Gemini đang đọc ảnh…" : message}</div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
