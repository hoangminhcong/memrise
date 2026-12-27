import React from "react";
import { ArrowRight, Flame, Flower2, LogOut, Plus, Sprout } from "lucide-react";
import { currentStreak, gardenDesigns, getTodayIsoInVietnam } from "./garden";
import { flowerStage } from "./flowers";
import Plant from "./Plant";
import flowerBedArt from "./art/flower-bed.webp";
import flowerShelfArt from "./art/flower-shelf.webp";
import seedlingArt from "./art/seedling.webp";
import sunflowerArt from "./art/sunflower.webp";
import "./garden-library.css";

const ARTWORK = {
  "flower-bed": flowerBedArt,
  "flower-shelf": flowerShelfArt,
  seedling: seedlingArt,
  sunflower: sunflowerArt,
};

const root = "#/courses";

export function GardenArt({ name }) {
  const src = ARTWORK[name] || ARTWORK["flower-bed"];
  return <img src={src} alt="" decoding="async" />;
}

export function GardenBanner({ account, library, course, pot, now, logout }) {
  const pots = library?.courses.flatMap((c) => c.pots);
  const stats = [
    [Sprout, pots?.length, "Chậu cây"],
    [Flower2, pots?.filter((p) => flowerStage(p, now) === 6).length, "Đã nở hoa"],
    [
      Flame,
      library && currentStreak(library.activity, getTodayIsoInVietnam(new Date(now))),
      "Ngày liên tiếp",
    ],
  ];
  return (
    <header className="garden-banner">
      <div className="garden-scenery" aria-hidden="true">
        <GardenArt name="flower-shelf" />
      </div>
      <div className="garden-avatar" aria-hidden="true">
        {pot ? (
          <Plant level={flowerStage(pot, now)} design={pot.plantDesign} large />
        ) : (
          <GardenArt name={course?.image ?? "sunflower"} />
        )}
      </div>
      <div className="garden-intro">
        <div className="garden-brand-row">
          <a className="garden-brand" href={root}>
            <Flower2 size={15} aria-hidden="true" /> Vườn Từ
          </a>
          {logout && (
            <button type="button" className="garden-logout" onClick={logout}>
              <LogOut size={13} aria-hidden="true" /> Đăng xuất
            </button>
          )}
        </div>
        {course ? (
          <nav aria-label="Đường dẫn vườn cây" className="garden-crumb">
            <a href={root}>Thư viện</a>
            {pot && (
              <>
                {" "}
                / <a href={root + "/" + course.id}>{course.title}</a>
              </>
            )}
          </nav>
        ) : (
          <p className="garden-crumb">Thư viện</p>
        )}
        <h1>{pot?.title || course?.title || "Vườn cây của tôi"}</h1>
        <p className="garden-caption">
          {pot
            ? pot.total + " từ vựng"
            : course
              ? course.pots.length + " chậu cây"
              : account.email}
        </p>
      </div>
      <dl className="garden-stats" aria-label="Thống kê vườn cây của tôi">
        {stats.map(([Icon, count, label]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <Icon size={23} aria-hidden="true" />
              {count ?? "–"}
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

function CourseCard({ course, now }) {
  const { image } = course;
  const total = course.pots.reduce((n, p) => n + p.total, 0);
  const steps = course.pots.reduce((n, p) => n + (p.learnedSteps ?? p.bloomed * 6), 0);
  const percent = total ? Math.round((steps / (total * 6)) * 100) : 0;
  const stages = course.pots.map((p) => flowerStage(p, now));
  const wilted = stages.includes(7);
  let status = "Mới gieo hạt";
  if (wilted) status = "Cần tưới";
  else if (stages.length && stages.every((stage) => stage === 6)) status = "Đã nở hoa";
  else if (percent >= 85) status = "Sắp thu hoạch";
  else if (percent > 0) status = "Chăm sóc";
  return (
    <a href={root + "/" + course.id} className="garden-card">
      <span className={"garden-art " + image}>
        <GardenArt name={image} />
        <span className="garden-art-badge" data-wilted={wilted || undefined}>
          <Sprout size={13} aria-hidden="true" /> {status}
        </span>
      </span>
      <div className="garden-card-body">
        <h3>{course.title}</h3>
        <p>{course.pots.length} chậu cây</p>
        <div className="garden-meter">
          <progress aria-label="Tiến độ học từ" value={percent} max="100" />
          <span>{percent}%</span>
        </div>
      </div>
    </a>
  );
}

export function GardenCollection({ courses, now, create }) {
  const names = new Set(courses.map((c) => c.title.toLocaleLowerCase("vi")));
  const suggestions = gardenDesigns
    .filter((d) => !names.has(d.title.toLocaleLowerCase("vi")))
    .slice(0, Math.max(0, 3 - courses.length));
  return (
    <>
      <div className="garden-heading">
        <h2>
          <Sprout aria-hidden="true" /> Vườn cây
        </h2>
        <button type="button" className="garden-create" onClick={() => create("")}>
          <Plus size={18} aria-hidden="true" /> Tạo vườn cây
        </button>
      </div>
      <div className="garden-grid">
        {courses.map((course) => (
          <CourseCard key={course.id} course={course} now={now} />
        ))}
        {suggestions.map(({ title, image }) => (
          <button
            type="button"
            className="garden-card garden-suggestion"
            key={title}
            onClick={() => create(title)}
            aria-label={"Tạo vườn " + title}
          >
            <span className={"garden-art " + image}>
              <GardenArt name={image} />
            </span>
            <span className="garden-card-body">
              <strong>{title}</strong>
              <span className="garden-hint">Gợi ý vườn mới</span>
              <span className="garden-status">
                Tạo vườn này <ArrowRight size={13} aria-hidden="true" />
              </span>
            </span>
          </button>
        ))}
        <button type="button" className="garden-add-card" onClick={() => create("")}>
          <span className="garden-add-art" aria-hidden="true">
            <GardenArt name="seedling" />
            <Plus />
          </span>
          Thêm vườn cây mới
        </button>
      </div>
    </>
  );
}
