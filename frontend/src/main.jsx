import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./api";
import { example } from "./learning";
import Study from "./Study";
import ImageScan, { entryIdentity } from "./ImageScan";
import Plant from "./Plant";
import { GardenDialog, PotCard } from "./PotCard";
import { flowerStage, flowerLabels, vietnamDate } from "./flowers";
import "./style.css";

const route = () => location.hash.slice(1).split("/").filter(Boolean);
const go = (path) => {
  location.hash = path;
};
function Brand() {
  return (
    <span className="brand">
      <span aria-hidden="true">✿</span> Vườn Từ
    </span>
  );
}
function Auth({ onAuth }) {
  const [savedEmail] = useState(() => {
    try { return localStorage.getItem("vuontu:login-email") || ""; } catch { return ""; }
  });
  const [remember, setRemember] = useState(Boolean(savedEmail));
  const [visible, setVisible] = useState(false);
  const [register, mode] = useState(false),
    [error, err] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    err("");
    try {
      const credentials = Object.fromEntries(new FormData(e.currentTarget));
      const account = await api("/auth/" + (register ? "register" : "login"), credentials);
      if (!register) {
        try {
          if (remember) localStorage.setItem("vuontu:login-email", account.email);
          else localStorage.removeItem("vuontu:login-email");
        } catch { /* Autofill also works without local storage. */ }
        if (remember && window.PasswordCredential && navigator.credentials?.store) {
          try {
            const login = new PasswordCredential({ id: account.email, password: credentials.password });
            navigator.credentials.store(login).catch(() => {});
          } catch { /* Use the browser's normal password-manager prompt. */ }
        }
      }
      onAuth(account);
    } catch (ex) {
      err(ex.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <section className="auth-art">
        <Brand />
        <div className="print">
          <div className="sun" />
          <Plant level={6} large />
        </div>
        <div className="art-footer">Học từ vựng Anh – Việt</div>
      </section>
      <section className="auth-pane">
        <div className="auth-form">
          <div className="tabs">
            {["Đăng nhập", "Đăng ký"].map((v, i) => (
              <button
                key={v}
                className={Number(register) === i ? "active" : ""}
                onClick={() => {
                  mode(!!i);
                  setVisible(false);
                  err("");
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <h1>{register ? "Tạo tài khoản" : "Đăng nhập"}</h1>
          <form key={register ? "register" : "login"} method="post" autoComplete="on" onSubmit={submit}>
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                defaultValue={register ? "" : savedEmail}
                required
                maxLength={254}
              />
            </label>
            <div>
              <label htmlFor="auth-password">Mật khẩu</label>
              <div className="password-field">
                <input
                  id="auth-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder={register ? "Ít nhất 8 ký tự" : ""}
                />
                <button type="button" aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  aria-pressed={visible} onClick={() => setVisible(v => !v)}>
                  <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/>
                    <circle cx="12" cy="12" r="3"/>
                    {visible && <path d="m3 3 18 18"/>}
                  </svg>
                </button>
              </div>
            </div>
            {!register && <label className="remember-login">
              <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
              Lưu mật khẩu trên trình duyệt này
            </label>}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Đang xử lý…" : register ? "Tạo tài khoản" : "Đăng nhập"}{" "}
              →
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
function usePronunciations(rows) {
  const [known, setKnown] = useState(() => new Map());
  const missing = new Set(rows.map(w => w.en.trim()).filter(en => en && !known.has(en)));
  const batch = JSON.stringify([...missing].slice(0, 500));
  useEffect(() => {
    const words = JSON.parse(batch);
    if (!words.length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await api("/import/pronunciations", { words }, controller.signal);
        if (!controller.signal.aborted)
          setKnown(prev => new Map([...prev, ...Object.entries(found)]));
      } catch {
        // Saving also resolves missing IPA locally on the server.
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [batch]);
  return known;
}

function Creator({ type, course, pot, existing = [], close, created }) {
  const append = type === "append";
  const wordForm = type !== "course";
  const heading = append
    ? "Nhập từ vào " + pot.title
    : wordForm
      ? "Tạo chậu cây"
      : "Tạo khóa học";
  const capacity = 500 - (append ? existing.length : 0);
  const [rows, setRows] = useState(
      append ? [] : [{ en: "", vi: "", pos: "", clue: "" }],
    ),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false),
    [scanning, setScanning] = useState(false);
  const pronunciations = usePronunciations(rows);
  function mergeScan(words) {
    setRows((current) => {
      const entered = current.filter((w) => Object.values(w).some(Boolean));
      const seen = new Set(
        [...(append ? existing : []), ...entered].map(entryIdentity),
      );
      const fresh = words.filter((w) => {
        const key = entryIdentity(w);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return [...entered, ...fresh];
    });
  }
  function edit(i, field, v) {
    setRows(prev => prev.map((w, j) => {
      if (i !== j) return w;
      if (field === "en" && w.en.trim().toLowerCase() !== v.trim().toLowerCase())
        return { ...w, en: v, ipa: null };
      return { ...w, [field]: v };
    }));
  }
  async function submit(e) {
    e.preventDefault();
    if (
      busy ||
      scanning ||
      (wordForm && (!rows.length || rows.length > capacity))
    )
      return;
    setBusy(true);
    error("");
    const title = new FormData(e.target).get("title");
    try {
      const id = await api(
        append
          ? "/pots/" + pot.id + "/words"
          : wordForm
            ? "/courses/" + course.id + "/pots"
            : "/courses",
        append
          ? { words: rows }
          : wordForm
            ? { title, words: rows }
            : { title },
      );
      created(id);
    } catch (ex) {
      error(ex.message);
      setBusy(false);
    }
  }
  useEffect(() => {
    function key(e) {
      if (e.key === "Escape" && !busy) close();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close, busy]);
  return (
    <div className="overlay">
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={heading}
      >
        <header>
          <h2>{heading}</h2>
          <button aria-label="Đóng" disabled={busy} onClick={close}>
            ×
          </button>
        </header>
        <form onSubmit={submit}>
          {!append && (
            <label>
              {type === "pot" ? "Tên chậu cây" : "Tên khóa học"}
              <input
                autoFocus
                name="title"
                required
                maxLength={120}
                placeholder={
                  type === "pot"
                    ? "Ví dụ: Level 1"
                    : "Ví dụ: Listening’s Vocabulary"
                }
              />
            </label>
          )}
          {wordForm && (
            <>
              <ImageScan
                busy={busy}
                scanning={scanning}
                setScanning={setScanning}
                add={mergeScan}
              />
              <div className="row-title">
                <h3>Từ vựng ({rows.length})</h3>
                {!append && (
                  <button
                    type="button"
                    className="textbtn"
                    onClick={() =>
                      setRows([
                        ...rows.filter((w) => w.en || w.vi || w.pos),
                        ...example.map(([en, vi, pos, synonyms]) => ({
                          en,
                          vi,
                          pos,
                          clue: "", synonyms,
                        })),
                      ])
                    }
                    disabled={rows.length > 495}
                  >
                    Thêm 5 từ mẫu
                  </button>
                )}
              </div>
              <div className="entry-list">
                {rows.map((word, i) => (
                  <div className="entry" key={i}>
                    {[
                      ["en", "Tiếng Anh", 180],
                      ["pos", "Từ loại", 30],
                      ["vi", "Nghĩa tiếng Việt", 400],
                      ["clue", "Gợi ý (tùy chọn)", 180],
                      ["synonyms", "Từ đồng nghĩa", 1500],
                    ].map(([key, name, max]) => (
                      <input
                        key={key}
                        aria-label={name + " " + (i + 1)}
                        placeholder={name}
                        maxLength={max}
                        required={key === "en" || key === "vi"}
                        value={word[key] ?? ""}
                        onChange={(e) => edit(i, key, e.target.value)}
                      />
                    ))}
                    <button
                      type="button"
                      disabled={!append && rows.length === 1}
                      aria-label={"Bỏ từ " + (i + 1)}
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                    <label className="ipa-field">
                      Phiên âm (IPA)
                      <input
                        aria-label={"IPA " + (i + 1)}
                        value={word.ipa ?? pronunciations.get(word.en.trim()) ?? ""}
                        placeholder={pronunciations.get(word.en.trim()) === ""
                          ? "Chưa có trong từ điển"
                          : "Tự điền theo từ tiếng Anh"}
                        maxLength={180}
                        onChange={e => edit(i, "ipa", e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={rows.length >= capacity}
                onClick={() =>
                  setRows([...rows, { en: "", vi: "", pos: "", clue: "" }])
                }
              >
                ＋ Thêm từ
              </button>
              {rows.length > capacity && (
                <p role="alert">
                  Chậu còn chỗ cho {capacity} từ. Hãy bỏ bớt{" "}
                  {rows.length - capacity} dòng trước khi lưu.
                </p>
              )}
            </>
          )}
          {err && <p role="alert">{err}</p>}
          <footer>
            <button type="button" disabled={busy} onClick={close}>
              Hủy
            </button>
            <button
              disabled={
                busy ||
                scanning ||
                (wordForm && (!rows.length || rows.length > capacity))
              }
              className="primary"
            >
              {busy
                ? "Đang lưu…"
                : append
                  ? "Thêm từ vào chậu"
                  : "Lưu " + (wordForm ? "chậu cây" : "khóa học")}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
function WitherSchedule({ pot, onSaved }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const localDate = pot.nextWitherAt
    ? new Date(Date.parse(pot.nextWitherAt) + 7 * 3600000).toISOString().slice(0, 16)
    : "";
  async function submit(event) {
    event.preventDefault();
    const date = new FormData(event.currentTarget).get("date");
    setError("");
    setSaving(true);
    try {
      await api("/pots/" + pot.id + "/wither-date", {
        nextWitherAt: new Date(date + ":00+07:00").toISOString(),
      });
      onSaved();
    } catch (ex) {
      setError(ex.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="wither-editor">
      <summary>Sửa ngày héo</summary>
      <form onSubmit={submit}>
        <label>Ngày và giờ héo (giờ Việt Nam)
          <input type="datetime-local" name="date" required defaultValue={localDate} />
        </label>
        <button disabled={saving}>{saving ? "Đang lưu…" : "Lưu lịch"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}

function Library({ account, logout }) {
  const [path, setPath] = useState(route),
    [courses, setCourses] = useState(null),
    [words, setWords] = useState(null),
    [revision, reload] = useState(0),
    [modal, setModal] = useState(""),
    [editing, setEditing] = useState(null),
    [now, setNow] = useState(Date.now),
    [imported, setImported] = useState(null),
    [error, setError] = useState("");
  const courseId = Number(path[1]),
    potId = Number(path[3]),
    mode = path[4];
  const course = courses?.find((x) => x.id === courseId),
    pot = course?.pots.find((p) => p.id === potId);
  useEffect(() => {
    const refreshClock = () => setNow(Date.now());
    const deadlines = (courses || []).flatMap((c) =>
      c.pots.map((p) => Date.parse(p.nextWitherAt)).filter((time) => time > now)
    );
    const nextDue = deadlines.reduce((a, b) => Math.min(a, b), Infinity);
    const timer = Number.isFinite(nextDue)
      ? setTimeout(refreshClock, Math.min(Math.max(nextDue - Date.now(), 0), 2147483647))
      : undefined;
    window.addEventListener("focus", refreshClock);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refreshClock);
    };
  }, [courses, now]);
  const stage = pot && flowerStage(pot, now);
  useEffect(() => {
    const nav = () => {
      setPath(route());
      setModal("");
      setEditing(null);
      setError("");
    };
    window.addEventListener("hashchange", nav);
    return () => window.removeEventListener("hashchange", nav);
  }, []);
  useEffect(() => {
    let live = true;
    api("/courses")
      .then((data) => {
        if (live) setCourses(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision, path.join("/")]);
  useEffect(() => {
    let live = true;
    setWords(null);
    if (potId)
      api("/pots/" + potId + "/words")
        .then((data) => {
          if (live) setWords({ potId, mode, data });
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [potId, revision, mode]);
  const base = "/courses/" + courseId,
    detail = base + "/pots/" + potId;
  const pool =
    words?.potId === potId && words.mode === mode ? words.data : null;
  if (pot && pool && ["learn", "speed"].includes(mode))
    return (
      <Study
        key={[potId, mode, revision].join("-")}
        account={account}
        course={course}
        pot={pot}
        pool={pool}
        mode={mode}
        leave={() => go(detail)}
        restart={() => {
          setWords(null);
          reload((n) => n + 1);
        }}
      />
    );
  function created(id) {
    setModal("");
    reload((n) => n + 1);
    if (modal === "append") {
      setImported({ potId, count: id });
      return;
    }
    go(modal === "course" ? "/courses/" + id : base + "/pots/" + id);
  }
  const loading = !courses || (pot && !pool);
  return (
    <>
      <header className="library-head">
        <div className="wrap top">
          <a href="#/courses" className="brandlink">
            <Brand />
          </a>
          <nav>
            <a href="#/courses">Khóa học</a>
            <button onClick={logout}>Đăng xuất</button>
          </nav>
        </div>
        <div className="wrap hero">
          <div className="cover">
            <Plant level={pot ? stage : course ? 4 : 6} large />
          </div>
          <div>
            <div className="crumb">
              <a href="#/courses">Thư viện</a>
              {course && (
                <>
                  {" "}
                  / <a href={"#" + base}>{course.title}</a>
                </>
              )}
              {pot && " / Chậu cây"}
            </div>
            <h1>{pot?.title || course?.title || "Khóa học của tôi"}</h1>
            <p>
              {pot
                ? pot.total + " từ vựng"
                : course
                  ? course.pots.length + " chậu cây"
                  : account.email}
            </p>
          </div>
        </div>
      </header>
      <main className="wrap library">
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              onClick={() => {
                setError("");
                reload((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </p>
        )}
        {loading ? (
          <p>Đang tải…</p>
        ) : (courseId && !course) || (potId && !pot) ? (
          <section className="blank">
            <h2>Không tìm thấy mục này</h2>
            <a href="#/courses">Về thư viện</a>
          </section>
        ) : pot ? (
          <>
            <div className="learnbar">
              <div>
                <b>
                  {flowerLabels[stage]} · {pot.bloomed} / {pot.total} từ đã học xong
                </b>
                <div className="progress slim">
                  <i style={{ width: (100 * pot.bloomed) / (pot.total || 1) + "%" }} />
                </div>
                {stage === 4 || stage === 5 ? (
                  <p>Thắng {2 - (pot.reviewWins || 0)} lượt Speed Review nữa để hoa nở.</p>
                ) : stage === 7 ? (
                  <p>Thắng một lượt Speed Review để hoa tươi lại.</p>
                ) : null}
                {stage >= 6 && <>
                  {pot.nextWitherAt && <p>{stage === 7 ? "Đã héo lúc " : "Sẽ héo lúc "}{vietnamDate(pot.nextWitherAt)} (giờ Việt Nam)</p>}
                  <WitherSchedule key={pot.id + ":" + pot.nextWitherAt} pot={pot} onSaved={() => reload((n) => n + 1)} />
                </>}
              </div>
              <div className="actions">
                <button disabled={!pot.total} onClick={() => go(detail + "/speed")}>
                  {stage === 7 ? "Tưới hoa · Speed Review" : "ϟ Speed Review"}
                </button>
                <button
                  className="mint"
                  disabled={!pot.total}
                  onClick={() => go(detail + "/learn")}
                >
                  Học bình thường →
                </button>
              </div>
            </div>
            <div className="section-title">
              <h2>Từ trong chậu</h2>
              <div className="actions">
                <span>Kỷ lục tốc độ · {pot.best} điểm</span>
                <button className="primary" onClick={() => setModal("append")}>
                  Nhập từ bằng AI
                </button>
              </div>
            </div>
            {imported?.potId === potId && (
              <p role="status">
                {imported.count
                  ? "Đã thêm " + imported.count + " từ vào chậu."
                  : "Các từ này đã có trong chậu."}
              </p>
            )}
            <div className="word-table">
              <div className="word-head"><b>Tiếng Anh</b><b>Nghĩa</b><b>Từ đồng nghĩa</b><span/></div>
              {pool.map((w) => (
                <div key={w.id}>
                  <b>
                    {w.en} <small>{w.pos}</small>
                    {w.ipa && <small className="word-ipa">{w.ipa}</small>}
                  </b>
                  <span>{w.vi}</span>
                  <button className="synonym-cell" aria-label={"Sửa từ đồng nghĩa của " + w.en} onClick={() => setEditing({ action: "synonyms", item: w })}>{w.synonyms || "—"} <small>✎</small></button>
                  <span title={"Cấp " + w.level + "/6"}>
                    {w.level === 6 ? "🌼" : w.level === 3 ? "🌱" : "·"}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="section-title course-heading">
              <h2>{course ? "Các chậu cây" : "Thư viện khóa học"}</h2>
              <div className="actions">
                {course && <>
                  <button onClick={() => setEditing({scope: "course", action: "title", item: course})}>Đổi tên khóa học</button>
                  <button onClick={() => setEditing({scope: "course", action: "delete", item: course})}>Xóa khóa học</button>
                </>}
                <button
                  className="primary"
                  onClick={() => setModal(course ? "pot" : "course")}
                >
                  ＋ Tạo {course ? "chậu cây" : "khóa học"}
                </button>
              </div>
            </div>
            {!(course ? course.pots : courses).length ? (
              <section className="blank">
                <Plant level={1} />
                <h3>{course ? "Chưa có chậu cây" : "Chưa có khóa học"}</h3>
                <p>
                  {course
                    ? "Thêm một chậu cây và nhập các từ muốn học."
                    : "Tạo khóa học đầu tiên để bắt đầu trồng từ."}
                </p>
              </section>
            ) : course ? (
              <div className="pot-grid">
                {course.pots.map((item, i) => <PotCard key={item.id} pot={item} index={i}
                  href={"#" + base + "/pots/" + item.id} now={now}
                  edit={(action, item) => setEditing({action, item})} />)}
              </div>
            ) : (
              <div className="tiles">
                {courses.map((item, i) => (
                  <a
                    className="tile"
                    key={item.id}
                    href={"#/courses/" + item.id}
                  >
                    <div className={"tileart tint" + (i % 3)}>
                      <Plant level={4} />
                    </div>
                    <h3>{item.title}</h3>
                    <p>
                      {item.pots.length} chậu cây
                    </p>
                  </a>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      {editing && <GardenDialog {...editing} close={() => setEditing(null)} saved={() => {
        if (editing.scope === "course" && editing.action === "delete") go("/courses");
        setEditing(null);
        reload(n => n + 1);
      }}/>}
      {modal && (
        <Creator
          type={modal}
          course={course}
          pot={pot}
          existing={pool || []}
          close={() => setModal("")}
          created={created}
        />
      )}
    </>
  );
}
function App() {
  const [account, setAccount] = useState(undefined),
    [error, setError] = useState("");
  function load() {
    setError("");
    api("/auth/me")
      .then(setAccount)
      .catch((e) =>
        e.status === 401 ? setAccount(null) : setError(e.message),
      );
  }
  useEffect(() => {
    load();
    const expired = () => setAccount(null);
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  async function logout() {
    try {
      await api("/auth/logout", {});
      go("/courses");
      setAccount(null);
    } catch (e) {
      setError(e.message);
    }
  }
  if (error)
    return (
      <main className="blank">
        <p role="alert">{error}</p>
        <button onClick={load}>Kết nối lại</button>
      </main>
    );
  if (account === undefined)
    return <main className="blank">Đang mở thư viện…</main>;
  return account ? (
    <Library account={account} logout={logout} />
  ) : (
    <Auth onAuth={setAccount} />
  );
}
createRoot(document.getElementById("root")).render(<App />);
