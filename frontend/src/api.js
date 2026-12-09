export async function api(path, body, signal) {
  const upload = body instanceof FormData;
  const response = await fetch(
    "/api" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: upload
            ? { "X-Vuon-Tu": "1" }
            : { "Content-Type": "application/json", "X-Vuon-Tu": "1" },
          body: upload ? body : JSON.stringify(body),
          signal,
        },
  );
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const e = new Error(
      data.message ||
        (response.status === 401
          ? "Vui lòng đăng nhập lại."
          : "Chưa kết nối được với máy chủ."),
    );
    e.status = response.status;
    if (e.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("session-expired"));
    throw e;
  }
  const raw = await response.text();
  return raw ? JSON.parse(raw) : null;
}
