import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Heart,
  Keyboard,
  Star,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { lookupReadings } from "./garden";
import { createLessonAudio } from "./lessonAudio";
import {
  nextBatch,
  refreshStudyWords,
  startRound,
  next,
  grade,
  startSpeed,
  speedNext,
  speedGrade,
  shuffle,
  timing,
} from "./learning";

function StudyText({ word, field }) {
  if (!word) return null;
  if (field === "vi") {
    return (
      <>
        {word.vi}{" "}
        <small className="study-pos">({word.pos || "chưa rõ từ loại"})</small>
      </>
    );
  }
  return (
    <>
      {word.en}
      <small className="study-ipa">{word.ipa || "Chưa có phiên âm"}</small>
    </>
  );
}

function TypedReading({ text, pool, submitted }) {
  const en = String(text || "").trim().toLowerCase();
  const known = pool.find((w) => w.en.toLowerCase() === en)?.ipa;
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!submitted || !en || known || en.length > 180) return;
    const controller = new AbortController();
    lookupReadings([en], controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ en, ipa: data[en] });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [en, known, submitted]);
  const ipa = known || (result?.en === en && result.ipa);
  if (!en || (!ipa && !submitted)) return null;
  return <small className="study-ipa">{ipa || "Chưa có phiên âm"}</small>;
}

function Speaker({ small = false, play }) {
  return (
    <button
      type="button"
      className={small ? "speaker small" : "speaker"}
      onClick={play}
      aria-label="Nghe lại phát âm"
    >
      <span className="speaker-core" aria-hidden="true">
        <Volume2 />
      </span>
    </button>
  );
}

function useSpeech(word, shouldPlay, trigger, lessonIds) {
  const audio = useRef(null);
  const clips = useRef(null);
  const [issue, setIssue] = useState("");

  useEffect(() => {
    if (!lessonIds) return;
    const cache = createLessonAudio();
    clips.current = cache;
    cache.preload(lessonIds);
    return () => {
      cache.close();
      clips.current = null;
    };
  }, [lessonIds]);

  const play = useCallback(async () => {
    if (!word) return;
    audio.current?.pause();
    window.speechSynthesis?.cancel();
    setIssue("");

    if (clips.current) {
      const player = new Audio();
      audio.current = player;
      try {
        const url = await clips.current.load(word.id);
        if (audio.current !== player) return;
        player.src = url;
        await player.play();
        return;
      } catch (e) {
        if (audio.current !== player || e.name === "AbortError") return;
        if (e.name === "NotAllowedError") {
          setIssue("Bấm loa để nghe phát âm.");
          return;
        }
        // Fall back to browser speech synthesis if server TTS is unreachable
        if (window.speechSynthesis && word.en) {
          try {
            const speech = new SpeechSynthesisUtterance(word.en);
            speech.lang = "en-US";
            speech.onerror = () =>
              setIssue("Chưa tải được phát âm. Bấm loa để thử lại.");
            window.speechSynthesis.speak(speech);
            return;
          } catch {
            /* Report standard audio issue below. */
          }
        }
        setIssue("Chưa tải được phát âm. Bấm loa để thử lại.");
      }
    }
  }, [word?.id, word?.en]);

  useEffect(() => {
    setIssue("");
    if (shouldPlay) play();
    return () => {
      audio.current?.pause();
      audio.current = null;
      window.speechSynthesis?.cancel();
    };
  }, [play, trigger, shouldPlay]);

  return { play, issue };
}

function restore(key, batch, round, pool) {
  try {
    const s = JSON.parse(localStorage.getItem(key));
    if (
      s?.round === round &&
      s.words.map((w) => w.id).join() === batch.map((w) => w.id).join() &&
      ["card", "question", "feedback", "correction", "finished"].includes(
        s.phase,
      )
    )
      return refreshStudyWords(s, pool);
  } catch {
    /* A fresh session still works when storage is unavailable. */
  }
  return startRound(batch, round, pool);
}

export default function Study(props) {
  if (
    props.mode === "learn" &&
    props.pool.length &&
    props.pool.every((w) => w.level === 6)
  )
    return <RepeatStudy {...props} />;
  return <StudyRound {...props} />;
}

function RepeatStudy(props) {
  const key = "vuontu:repeat:" + props.account.id + ":" + props.pot.id;
  const [levels, setLevels] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  });
  const pending = useRef(levels);
  const pool = React.useMemo(
    () => props.pool.map((w) => ({ ...w, level: levels[w.id] || 0 })),
    [props.pool, levels],
  );
  const saveRound = useCallback(
    (s) => {
      const updated = { ...levels };
      for (const word of s.words) updated[word.id] = 3 * s.round;
      pending.current = props.pool.every((w) => updated[w.id] === 6)
        ? {}
        : updated;
      try {
        localStorage.setItem(key, JSON.stringify(pending.current));
      } catch {}
    },
    [levels, key, props.pool],
  );
  const batch = nextBatch(pool);
  return (
    <StudyRound
      {...props}
      key={batch[0]?.id + ":" + batch[0]?.level}
      pool={pool}
      savePractice={saveRound}
      restart={() => setLevels(pending.current)}
    />
  );
}

function StudyRound({
  account,
  course,
  pot,
  pool,
  mode,
  garden,
  leave,
  restart,
  savePractice,
}) {
  const speed = mode === "speed";
  const batch = React.useMemo(() => nextBatch(pool), [pool]);
  const round = batch[0]?.level === 3 ? 2 : 1;
  const key =
    (savePractice ? "vuontu:repeat-round:" : "vuontu:1:") +
    account.id +
    ":" +
    pot.id;
  const [s, set] = useState(() =>
    speed
      ? { ...startSpeed(pool), attemptId: crypto.randomUUID() }
      : batch.length
        ? restore(key, batch, round, pool)
        : { phase: "complete" },
  );
  const [draft, setDraft] = useState(null);
  const [keys, help] = useState(false);
  const [revealedTurn, setRevealedTurn] = useState(null);
  const [lessonIds] = useState(() => {
    const ids = (s.queue || s.words || []).map((w) => w.id);
    return s.task ? [s.task.id, ...ids] : ids;
  });
  const [saveState, save] = useState("pending");
  const [attempt, retry] = useState(0);
  const [storageIssue, storageError] = useState(false);
  const input = useRef(null);

  const task = s.task || {};
  const word = (speed ? pool : s.words || []).find((w) => w.id === task.id);
  const feedback = s.phase === "feedback";
  const card = s.phase === "card" || s.phase === "correction";
  const question = s.phase === "question";
  const typing = task.kind === "typing";
  const listening = task.prompt === "audio";
  const nextEnabled = card;
  const turn = [s.phase, task.id, s.turn, s.index].join(":");
  const typed = draft?.turn === turn ? draft.text : "";
  const type = (text) => setDraft({ turn, text });
  const reveal = revealedTurn === turn;

  const automatic = speed
    ? feedback
    : card ||
      (question && ["audio", "en"].includes(task.prompt)) ||
      (feedback && s.feedback.ok && (s.round === 2 || task.field === "en"));

  const { play, issue } = useSpeech(
    word,
    automatic,
    s.phase + ":" + (s.turn ?? s.index),
    s.phase === "finished" || s.phase === "complete" ? null : lessonIds,
  );

  const english = word?.en;
  const letters = React.useMemo(
    () =>
      english
        ? shuffle([...new Set((english.toLowerCase() + "er").replace(/ /g, ""))])
        : [],
    [english],
  );

  function advance() {
    set((prev) => next(prev, pool));
  }
  function answer(value) {
    set((prev) => (speed ? speedGrade(prev, value) : grade(prev, value)));
  }

  useEffect(() => {
    if (!speed && s.words) {
      try {
        localStorage.setItem(key, JSON.stringify(s));
      } catch {
        storageError(true);
      }
    }
  }, [s, speed, key]);

  useEffect(() => {
    if (question && typing) input.current?.focus();
  }, [turn, question, typing]);

  useEffect(() => {
    let id;
    if (s.phase === "countdown") {
      id = setTimeout(
        () =>
          set(s.count > 1 ? { ...s, count: s.count - 1 } : speedNext(s, pool)),
        timing.countdown,
      );
    } else if (speed && question) {
      id = setTimeout(
        () => set((prev) => (prev === s ? speedGrade(prev, null) : prev)),
        Math.max(0, s.deadline - Date.now()),
      );
    } else if (feedback) {
      id = setTimeout(
        () =>
          set((prev) =>
            prev !== s ? prev : speed ? speedNext(s, pool) : next(s, pool),
          ),
        speed ? timing.speedFeedback : timing.feedback,
      );
    }
    return () => clearTimeout(id);
  }, [s, speed, pool, question, feedback]);

  useEffect(() => {
    if (s.phase !== "finished") return;
    let live = true;
    const result = savePractice
      ? garden
          .recordPractice(s.completedAt ?? Date.now())
          .then(() => savePractice(s))
      : speed
        ? garden.saveSpeed(
            pot.id,
            s.correct * 200,
            s.index,
            s.attemptId,
            s.completedAt,
          )
        : garden.saveRound(
            pot.id,
            s.round,
            s.words.map((w) => w.id),
            s.completedAt,
          );
    result
      .then(() => {
        if (live) save("ok");
      })
      .catch((e) => {
        if (live) save(e.message);
      });
    return () => {
      live = false;
    };
  }, [garden, s, pot.id, speed, attempt, savePractice]);

  useEffect(() => {
    function hotkey(e) {
      if (e.repeat || e.isComposing || keys) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "r" &&
        !speed &&
        word
      ) {
        e.preventDefault();
        play();
        return;
      }
      if (e.key === "Enter" && nextEnabled) {
        e.preventDefault();
        advance();
      }
      if (e.key === "Enter" && typing && question && typed.trim()) {
        e.preventDefault();
        answer(typed);
      }
      if (!typing && question && /^[1-4]$/.test(e.key)) {
        const opt = task.options[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          answer(opt.id);
        }
      }
    }
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  });

  const pct = s.words ? (100 * s.correct) / (s.words.length * 3) : 0;
  const clue = word?.clue && <span className="clue">{word.clue}</span>;
  const title = speed ? course.title : course.title + " – " + pot.title;
  const score = (s.correct || 0) * (speed ? 200 : s.round === 2 ? 100 : 50);
  const finished = s.phase === "finished" || s.phase === "complete";
  const more =
    !speed &&
    batch.length &&
    (s.round === 1 ||
      pool.some((w) => w.level < 6 && !batch.some((b) => b.id === w.id)));
  const prompt = card
    ? ""
    : typing
      ? listening
        ? "Type what you hear"
        : "Type the correct translation"
      : listening
        ? task.field === "en"
          ? "Choose the answer you hear"
          : "Choose the translation for what you hear"
        : "Pick the correct answer";

  function nextSession() {
    try {
      if (!speed) localStorage.removeItem(key);
    } catch {}
    restart();
  }

  return (
    <section className={"session " + (speed ? "speed" : "normal")}>
      <header className="session-header">
        <div>
          <span className="mode-icon" aria-hidden="true">
            {speed ? <Zap /> : <BookOpen />}
          </span>
          <button type="button" onClick={leave} className="session-name">
            {title}
          </button>
          <button
            type="button"
            className="iconkey"
            aria-label="Phím tắt"
            aria-expanded={keys}
            onClick={() => help(!keys)}
          >
            <Keyboard size={21} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="exit"
            onClick={leave}
            aria-label="Rời buổi học"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
      </header>
      {keys && (
        <aside className="key-help">
          <button
            type="button"
            onClick={() => help(false)}
            aria-label="Đóng hướng dẫn"
          >
            ×
          </button>
          <b>Phím tắt</b>
          <p>1–4 · Chọn đáp án</p>
          {!speed && (
            <>
              <p>Enter · Tiếp tục / kiểm tra</p>
              <p>Ctrl + R · Nghe lại</p>
            </>
          )}
        </aside>
      )}
      {s.phase === "countdown" ? (
        <div className="countdown" key={s.count} aria-live="polite">
          {s.count}
        </div>
      ) : finished ? (
        <section className="finish">
          <div className="finish-icon">
            {speed ? "ϟ" : s.round === 1 ? "🌱" : "🌼"}
          </div>
          <h1>
            {speed
              ? s.lives
                ? "Hoàn tất Speed Review"
                : "Đã hết tim"
              : s.phase === "complete"
                ? "Đã học xong các từ trong chậu"
                : s.round === 1
                  ? "Hoàn tất Round 1"
                  : "Hoàn tất Round 2"}
          </h1>
          {s.phase !== "complete" && (
            <>
              <p>
                {speed
                  ? s.correct +
                    " / " +
                    s.queue.length +
                    " từ đúng · " +
                    score +
                    " điểm"
                  : s.words.length +
                    " từ đạt cấp " +
                    3 * s.round +
                    "/6 · " +
                    s.mistakes +
                    " lần trả lời sai"}
              </p>
              {saveState === "pending" ? (
                <p>Đang lưu kết quả…</p>
              ) : saveState && saveState !== "ok" ? (
                <p role="alert">
                  {saveState}{" "}
                  <button
                    type="button"
                    onClick={() => {
                      save("pending");
                      retry((n) => n + 1);
                    }}
                  >
                    Lưu lại
                  </button>
                </p>
              ) : null}
            </>
          )}
          <div className="actions">
            <button
              type="button"
              onClick={leave}
              disabled={s.phase === "finished" && saveState === "pending"}
            >
              Về chậu cây
            </button>
            {(speed || batch.length > 0) && (
              <button
                type="button"
                className="garden-press"
                disabled={saveState !== "ok"}
                onClick={nextSession}
              >
                {speed
                  ? "Chơi lại"
                  : !more
                    ? "Học lại từ đầu"
                    : s.round === 1
                      ? "Vào Round 2 →"
                      : "Học nhóm từ tiếp theo →"}
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="practice">
          {speed ? (
            <>
              <div className="speed-meta">
                <span
                  className="hearts"
                  role="img"
                  aria-label={s.lives + " tim"}
                >
                  {[1, 2, 3].map((i) => (
                    <Heart
                      className={s.lives >= i ? "" : "lost"}
                      key={i}
                      size={23}
                      aria-hidden="true"
                    />
                  ))}
                </span>
                <b className="score-pill" aria-label={score + " điểm"}>
                  <Star size={15} aria-hidden="true" /> {score}
                </b>
              </div>
              <div className="time-track" aria-label="Thời gian còn lại">
                {question ? (
                  <i
                    key={s.index}
                    className="draining"
                    style={{ "--timer-duration": timing.speedQuestion + "ms" }}
                  />
                ) : (
                  <i
                    key={"refill-" + s.index}
                    className="refilling"
                    style={{
                      "--remaining": s.feedback.remaining,
                      "--timer-duration": timing.speedRefill + "ms",
                    }}
                  />
                )}
              </div>
              <p className="correct-count">
                Correct: <b>{s.correct}</b>
              </p>
            </>
          ) : (
            <div className="study-meter">
              <div
                className="progress"
                role="progressbar"
                aria-label="Tiến độ lượt học"
                aria-valuenow={Math.round(pct)}
              >
                <i style={{ width: pct + "%" }} />
              </div>
              <b className="score-pill" aria-label={score + " điểm"}>
                <Star size={15} aria-hidden="true" /> {score}
              </b>
            </div>
          )}
          <div className="practice-cols">
            <div className="question-body">
              {card ? (
                <div className="flashcard">
                  {s.phase === "correction" && (
                    <div className="error-line">
                      Đáp án của bạn{" "}
                      <b>
                        {s.feedback.answer == null ? (
                          "Chưa trả lời"
                        ) : typing ? (
                          <>
                            {s.feedback.answer}
                            <TypedReading
                              text={s.feedback.answer}
                              pool={pool}
                              submitted
                            />
                          </>
                        ) : (
                          <StudyText
                            word={task.options?.find(
                              (o) => o.id === s.feedback.answer,
                            )}
                            field={task.field}
                          />
                        )}
                      </b>
                    </div>
                  )}
                  <p className="flashcard-label">English</p>
                  <h1>
                    <StudyText word={word} field="en" />
                  </h1>
                  <hr />
                  <p className="flashcard-label">Vietnamese</p>
                  <h2>
                    <StudyText word={word} field="vi" />
                  </h2>
                  {clue && (
                    <>
                      <hr />
                      <p className="flashcard-label">Attributes</p>
                      {clue}
                    </>
                  )}
                  <hr />
                  <p className="flashcard-label">Audio</p>
                  <Speaker small play={play} />
                </div>
              ) : (
                <>
                  {!speed && <h2 className="instruction">{prompt}</h2>}
                  <div className={listening ? "audio-layout" : ""}>
                    {listening ? (
                      <div className="listen">
                        <Speaker play={play} />
                        {clue}
                        {reveal && (
                          <strong>
                            <StudyText word={word} field="en" />
                          </strong>
                        )}
                      </div>
                    ) : (
                      <div className="text-prompt">
                        <StudyText word={word} field={task.prompt} />
                        {!speed && clue}
                      </div>
                    )}
                    {typing ? (
                      <div className="typing">
                        <label htmlFor="answer">English</label>
                        <input
                          id="answer"
                          ref={input}
                          autoComplete="off"
                          spellCheck="false"
                          autoCapitalize="off"
                          className={
                            feedback ? (s.feedback.ok ? "right" : "wrong") : ""
                          }
                          disabled={feedback}
                          value={feedback ? (s.feedback.answer ?? "") : typed}
                          onChange={(e) => type(e.target.value)}
                        />
                        <TypedReading
                          text={feedback ? s.feedback.answer : typed}
                          pool={pool}
                          submitted={feedback}
                        />
                        <div className="letters">
                          {letters.map((l) => (
                            <button
                              type="button"
                              key={l}
                              disabled={feedback}
                              onClick={() => {
                                type(typed + l);
                                input.current?.focus();
                              }}
                            >
                              {l}
                            </button>
                          ))}
                          {word.en.includes(" ") && (
                            <button
                              type="button"
                              disabled={feedback}
                              onClick={() => type(typed + " ")}
                            >
                              ␣
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={feedback}
                            aria-label="Xóa một ký tự"
                            onClick={() => {
                              type(typed.slice(0, -1));
                              input.current?.focus();
                            }}
                          >
                            ⌫
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={"options " + (listening ? "vertical" : "")}
                      >
                        {task.options.map((o, i) => (
                          <button
                            type="button"
                            key={o.id}
                            disabled={!question}
                            data-chosen={
                              (feedback && o.id === s.feedback.answer) ||
                              undefined
                            }
                            onClick={() => answer(o.id)}
                            className={
                              feedback
                                ? o.id === word.id
                                  ? "right"
                                  : o.id === s.feedback.answer
                                    ? "wrong"
                                    : "muted"
                                : ""
                            }
                          >
                            <span className="answer-face">
                              <kbd>{i + 1}</kbd>
                              <span>
                                <StudyText word={o} field={task.field} />
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              {issue && !speed && (
                <p className="audio-issue">
                  {issue}{" "}
                  {listening && (
                    <button
                      type="button"
                      onClick={() => setRevealedTurn(turn)}
                    >
                      Xem chữ
                    </button>
                  )}
                </p>
              )}
            </div>
            {!speed && (
              <aside className="rail">
                <button
                  type="button"
                  className={
                    nextEnabled || (typing && typed)
                      ? "next"
                      : feedback
                        ? s.feedback.ok
                          ? "yes"
                          : "incorrect"
                        : ""
                  }
                  disabled={feedback}
                  onClick={() =>
                    nextEnabled
                      ? advance()
                      : typing && typed.trim()
                        ? answer(typed)
                        : answer(null)
                  }
                >
                  <span className="rail-symbol" aria-hidden="true">
                    {nextEnabled ? (
                      <ChevronRight />
                    ) : feedback ? (
                      s.feedback.ok ? (
                        <Check />
                      ) : (
                        <X />
                      )
                    ) : typing && typed ? (
                      <ChevronRight />
                    ) : (
                      <CircleHelp />
                    )}
                  </span>
                  {nextEnabled
                    ? "Next"
                    : feedback
                      ? s.feedback.ok
                        ? "Correct!"
                        : "Chưa đúng"
                      : typing && typed
                        ? "Check answer"
                        : "I don’t know"}
                </button>
                <span className="level-icon">
                  {word.level === 6 ? "🌼" : "🌱"}
                </span>
                <small>
                  R{s.round} · {word.level}/6
                </small>
              </aside>
            )}
          </div>
          {storageIssue && (
            <p role="alert">
              Trình duyệt chưa lưu được lượt hiện tại. Kết quả sẽ được gửi khi
              hoàn tất round.
            </p>
          )}
        </section>
      )}
    </section>
  );
}
