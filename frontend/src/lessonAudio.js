// Keep clips in memory for this lesson. The authenticated endpoint uses Cache-Control: no-store.
export function createLessonAudio() {
  const controller = new AbortController();
  const pending = new Map();
  const urls = new Map();

  function load(id) {
    if (urls.has(id)) return Promise.resolve(urls.get(id));
    if (pending.has(id)) return pending.get(id);
    const request = fetch("/api/words/" + id + "/audio", { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Audio unavailable");
        return response.blob();
      })
      .then(blob => {
        controller.signal.throwIfAborted();
        const url = URL.createObjectURL(blob);
        urls.set(id, url);
        return url;
      }).finally(() => pending.delete(id));
    pending.set(id, request);
    return request;
  }

  async function preload(ids) {
    const queue = new Set(ids).values();
    async function worker() {
      for (const id of queue) {
        if (controller.signal.aborted) return;
        try { await load(id); } catch { /* A tap on the speaker can retry. */ }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
  }

  function close() {
    controller.abort();
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
  }
  return { load, preload, close };
}
