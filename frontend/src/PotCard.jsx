import React, { useEffect, useId, useRef, useState } from "react";
import { Droplet } from "lucide-react";
import Plant from "./Plant";
import { flowerLabels, flowerStage } from "./flowers";

function Icon({ name }) {
  const paths = {
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v5m10-5v5M3 11h18" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V3h8v3M6 6l1 14h10l1-14M10 10v7m4-7v7" />
      </>
    ),
    pencil: (
      <>
        <path d="m5 15 11-11 4 4L9 19l-5 1zM14 6l4 4" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh",
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function PotCard({ pot, href, now, edit }) {
  const droplet = useId();
  const timer = useRef(null);
  const [watering, setWatering] = useState(false);
  const stage = flowerStage(pot, now);
  const wilted = stage === 7;
  const date = pot.nextWitherAt && new Date(pot.nextWitherAt);
  const due = date && dateFormat.format(date);
  const budding = stage === 4 || stage === 5;
  const practice = href + (stage >= 4 ? "/speed" : "/learn");
  const waterLabel = wilted
    ? "Tưới hoa"
    : stage >= 4
      ? "Ôn tập"
      : "Tưới từ mới";

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function water() {
    if (!pot.total || timer.current !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      location.hash = practice;
      return;
    }
    setWatering(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setWatering(false);
      location.hash = practice;
    }, 680);
  }

  return (
    <article className="pot-card">
      <a href={href} className="pot-link" aria-label={"Mở chậu " + pot.title}>
        <span className="garden-art pot-art">
          <span className="garden-art-badge" data-wilted={wilted || undefined}>
            {flowerLabels[stage]}
          </span>
          <Plant level={stage} design={pot.plantDesign} />
          {watering && (
            <span className="garden-water-drops" aria-hidden="true">
              <Droplet size={16} />
              <Droplet size={13} />
              <Droplet size={15} />
            </span>
          )}
        </span>
        <div className="pot-status">
          {stage >= 6 ? (
            <>
              <strong className={stage === 7 ? "wilted" : "bloomed"}>
                {stage === 7 ? "Hoa héo · Ôn ngay" : "✓ Đã nở"}
              </strong>
              {date && (
                <small>
                  {timeFormat.format(date)} {due}
                </small>
              )}
              {stage === 6 && due === dateFormat.format(now) && (
                <em>Phải tưới hôm nay</em>
              )}
              {stage === 6 && due === dateFormat.format(now + 86400000) && (
                <em>Phải tưới ngày mai</em>
              )}
            </>
          ) : (
            <>
              <progress
                aria-label={budding ? "Lượt ôn thắng" : "Số từ đã học"}
                max={budding ? 2 : pot.total || 1}
                value={budding ? pot.reviewWins || 0 : pot.bloomed}
              />
              <strong>
                {budding
                  ? (pot.reviewWins || 0) + " / 2 Siêu tốc"
                  : pot.bloomed + " / " + pot.total + " từ"}
              </strong>
            </>
          )}
        </div>
      </a>
      <div className="pot-card-title">
        <a href={href}>{pot.title}</a>
        <button
          type="button"
          className="pot-edit-title"
          aria-label={"Đổi tên " + pot.title}
          onClick={() => edit("title", pot)}
        >
          <Icon name="pencil" />
        </button>
      </div>
      <button
        type="button"
        className="pot-water"
        aria-label={waterLabel + " · " + pot.title}
        disabled={!pot.total || watering}
        onClick={water}
      >
        <span className="pot-water-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="15" height="15">
            <defs>
              <linearGradient id={droplet} x1="20%" y1="0%" x2="80%" y2="100%">
                <stop stopColor="#f3ffff" />
                <stop offset=".48" stopColor="#b4f1f4" />
                <stop offset="1" stopColor="#51c8e0" />
              </linearGradient>
            </defs>
            <path
              d="M12 2.5C9 6 5 11.5 5 15.2a7 7 0 0 0 14 0C19 11.5 15 6 12 2.5Z"
              fill={`url(#${droplet})`}
            />
            <ellipse
              cx="9.5"
              cy="13.8"
              rx="1.15"
              ry="2.5"
              transform="rotate(20 9.5 13.8)"
              fill="#fff"
              opacity=".8"
            />
          </svg>
        </span>
        {watering ? "Đang tưới…" : waterLabel}
      </button>
      <div className="pot-tools">
        <button
          type="button"
          title="Sửa ngày héo"
          aria-label={"Sửa ngày héo của " + pot.title}
          onClick={() => edit("date", pot)}
        >
          <Icon name="calendar" />
        </button>
        <button
          type="button"
          title="Xóa chậu"
          aria-label={"Xóa chậu " + pot.title}
          onClick={() => edit("delete", pot)}
        >
          <Icon name="trash" />
        </button>
      </div>
    </article>
  );
}

export function GardenDialog({
  action,
  item,
  scope = "pot",
  garden,
  now,
  close,
  saved,
}) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const noun = scope === "course" ? "vườn cây" : "chậu";
  const labels = {
    title: "Đổi tên " + noun,
    date: "Sửa ngày héo",
    delete: "Xóa " + noun,
    synonyms: "Từ đồng nghĩa",
  };
  const initial =
    action === "date" && item.nextWitherAt
      ? new Date(Date.parse(item.nextWitherAt) + 25200000)
          .toISOString()
          .slice(0, 16)
      : item[action] || "";
  const locked = action === "date" && flowerStage(item, now) < 6;

  async function submit(e) {
    e.preventDefault();
    if (busy || locked) return;
    const value = new FormData(e.currentTarget).get("value");
    setBusy(true);
    try {
      if (action === "synonyms") await garden.setSynonyms(item.id, value);
      else if (action === "date") {
        await garden.reschedule(
          item.id,
          new Date(value + ":00+07:00").toISOString(),
        );
      } else if (action === "title") {
        await garden.rename(scope, item.id, value);
      } else {
        await garden.remove(scope, item.id);
      }
      saved();
    } catch (ex) {
      setError(ex.message);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="garden-dialog"
      aria-labelledby="garden-action"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="garden-action">{labels[action]}</h2>
        {action === "delete" ? (
          <p>
            Xóa {noun} <b>{item.title}</b> cùng{" "}
            {scope === "course"
              ? item.pots.length +
                " chậu cây, toàn bộ từ vựng và tiến độ học"
              : item.total + " từ và tiến độ học của chậu"}
            ?
          </p>
        ) : locked ? (
          <p>
            Chậu {item.title} sẽ có lịch héo sau khi học hết từ và thắng hai
            lượt Speed Review.
          </p>
        ) : (
          <label>
            {action === "date"
              ? "Ngày và giờ héo (giờ Việt Nam)"
              : action === "title"
                ? "Tên " + noun
                : item.en}
            <input
              autoFocus
              name="value"
              type={action === "date" ? "datetime-local" : "text"}
              defaultValue={initial}
              maxLength={action === "title" ? 120 : 1500}
              required={action !== "synonyms"}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" disabled={busy} onClick={close}>
            {locked ? "Đóng" : "Hủy"}
          </button>
          {!locked && (
            <button
              className={action === "delete" ? "danger" : "primary"}
              disabled={busy}
            >
              {action === "delete" ? labels.delete : "Lưu"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
