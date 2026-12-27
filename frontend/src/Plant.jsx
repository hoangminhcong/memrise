import React, { useId } from "react";

const stems = [
  null,
  "M70 108 Q68 92 71 86",
  "M70 108 Q65 89 72 73",
  "M70 108 Q66 83 73 59",
  "M70 108 Q66 80 73 53",
  "M70 108 Q66 78 73 49",
  "M70 108 Q66 75 73 45",
  "M70 108 Q65 62 89 64",
];
const leavesBySize = [
  [],
  [[70, 103, -0.42], [70, 98, 0.38]],
  [[69, 103, -0.64], [70, 96, 0.59]],
  [[69, 104, -0.91], [69, 97, 0.8], [70, 87, -0.53]],
];
const green = ["#b3dc75", "#7caf47", "#3e7b35"];
const plantLooks = {
  "tulip-coral": { species: "tulip", petals: ["#ffd1cc", "#f98391", "#b83758"], foliage: green },
  "tulip-amber": { species: "tulip", petals: ["#ffeb9a", "#ffbf4f", "#be6c20"], foliage: green },
  bluebell: { species: "bluebell", petals: ["#c4f0ff", "#65bae9", "#376eae"], foliage: ["#b5deb2", "#69a376", "#386654"] },
  lavender: { species: "lavender", petals: ["#e3d0ff", "#aa87e6", "#684497"], foliage: ["#c8ddb3", "#84a782", "#4e775e"] },
  cactus: { species: "cactus", petals: ["#ffd19b", "#f98d62", "#bd4f48"], foliage: ["#b4e0a6", "#64ad85", "#327355"] },
};
const wiltedPetals = ["#e2c080", "#c99654", "#8d6040"];
const wiltedFoliage = ["#b6aa60", "#8d8b49", "#6e6e37"];
const cactusSize = [0, 0.27, 0.48, 0.7, 0.86, 0.94, 1, 0.9];

function Blossom({ species, paint, shade, stem }) {
  if (species === "bluebell") {
    return (
      <g>
        <path d="M0 14Q-3-14 13-14M1-3Q-9-15-16-8M0 6Q9-3 22 3" fill="none" stroke={stem} strokeWidth="2.6" strokeLinecap="round" />
        {[[13, -14, -18, 0.98], [-16, -8, 25, 0.81], [22, 3, -29, 0.67]].map(([x, y, angle, size]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
            <path d="M-6 0C-5-6 5-6 6 0Q8 9 12 12Q7 18 0 16Q-7 18-12 12Q-8 9-6 0Z" fill={paint("petal")} />
            <path d="M-11 12Q0 9 11 12Q5 18 0 16Q-6 18-11 12Z" fill={paint("petal-back")} />
            <path d="M-4 0Q-6 4-6 8" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
            <circle cy="15" r="2.1" fill="#ffe3a2" />
          </g>
        ))}
      </g>
    );
  }

  if (species === "lavender") {
    return (
      <g>
        <path d="M0 17Q1-1 0-22M-1 15Q-11 6-16-10M2 14Q10 7 16-9" fill="none" stroke={stem} strokeWidth="2.4" strokeLinecap="round" />
        {[[0, -20, 0, 1], [-16, -11, -22, 0.79], [16, -10, 22, 0.82]].map(([x, y, angle, size]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`} fill={paint("petal")}>
            <ellipse rx="3.1" ry="5.6" />
            <path d="M0 8C-8 8-9 0-4 1Q0 2 0 8ZM0 10C8 9 9 1 4 3Q0 4 0 10ZM0 15C-8 16-9 9-4 9Q0 10 0 15ZM0 17C8 16 9 9 4 11Q0 12 0 17Z" />
            <path d="M-1 0L-1-3M-5 4l2 1M4 7l2-2" stroke="#fff" strokeWidth="1.05" strokeLinecap="round" opacity=".55" />
          </g>
        ))}
      </g>
    );
  }

  return (
    <g>
      <path d="M0-21C-12-13-16 4 0 12C16 4 12-13 0-21Z" fill={paint("petal-back")} />
      <path d="M14-15C22-2 16 14 0 14C1 2 5-10 14-15Z" fill={paint("petal-back")} />
      <path d="M-16-17C-9-15-3-8 0-3C4-10 11-14 18-16C19 4 12 15 0 15C-13 15-20 2-16-17Z" fill={paint("petal")} />
      <path d="M-12-11Q-12-2-8 3" stroke="#fff8eb" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".66" />
      <path d="M0-3Q3 3 0 9" stroke={shade} strokeWidth="1.35" strokeLinecap="round" fill="none" opacity=".35" />
    </g>
  );
}

function Cactus({ level, paint, shade, wilted }) {
  return (
    <g transform={`translate(70 107) rotate(${wilted ? 14 : 0}) scale(${cactusSize[level]})`}>
      <path d="M-13-3C-28-4-35-24-26-29C-17-34-12-24-9-8ZM13-5C26-6 31-28 24-32C16-36 11-19 10-7Z" fill={paint("leaf")} />
      <path d="M-16 0C-26-15-21-45-8-49C7-55 18-45 20-28Q23-9 14 0Z" fill={paint("leaf")} />
      <path d="M-11-43Q-23-23-11-5M-1-48Q8-23 1-3M10-43Q23-19 12-5" stroke={shade} strokeWidth="1.4" fill="none" opacity=".56" />
      <path d="M-10-34l-2-2m9 9 2-2m13 7 2-1m-8 11 2 1m-24-9-2-1m38 3 2-2" stroke="#fff5d1" strokeWidth="1.4" strokeLinecap="round" opacity=".77" />
      {level === 4 && <path d="M1-49Q-9-54-2-63Q8-59 8-52Z" fill={paint("petal")} />}
      {level >= 5 && (
        <g transform="translate(1 -51)">
          <path d="M0 3C-10 6-20-2-15-9Q-10-15-3-8Q-7-19 1-19Q9-19 7-8Q16-17 19-8Q22 1 0 3Z" fill={paint("petal-back")} />
          <path d="M0 5C-11 4-13-4-8-7Q-3-9 1-3Q7-12 12-6Q16 1 0 5Z" fill={paint("petal")} />
          <ellipse cx="1" cy="-3" rx="4.1" ry="2.7" fill="#ffdf80" />
        </g>
      )}
    </g>
  );
}

export default function Plant({ level = 2, large = false, design = "tulip-coral" }) {
  const id = useId();
  const wilted = level === 7;
  const look = plantLooks[design] ?? plantLooks["tulip-coral"];
  const petals = wilted ? wiltedPetals : look.petals;
  const foliage = wilted ? wiltedFoliage : look.foliage;
  const stem = wilted ? "#827e46" : foliage[2];
  const flowerAt = wilted
    ? "translate(97 52) rotate(35)"
    : level === 5
      ? "translate(73 39) scale(.83)"
      : "translate(73 35)";
  const leaves = wilted ? [[69, 102, -0.69], [73, 89, 0.62]] : leavesBySize[Math.min(level, 3)] ?? [];
  const paint = (name) => `url(#${id}-${name})`;

  return (
    <span aria-hidden="true" data-plant={design} className={"plant" + (large ? " large" : "")}>
      <svg viewBox="0 0 140 160" width="100%" height="100%">
        <defs>
          <linearGradient id={id + "-clay"} x2="100%" y2="14%">
            <stop stopColor="#a4562e" />
            <stop offset=".26" stopColor="#df9561" />
            <stop offset=".55" stopColor="#bf6939" />
            <stop offset="1" stopColor="#874322" />
          </linearGradient>
          <linearGradient id={id + "-rim"} x2="12%" y2="100%">
            <stop stopColor="#f2b382" />
            <stop offset=".48" stopColor="#d3804d" />
            <stop offset="1" stopColor="#a6532d" />
          </linearGradient>
          <radialGradient id={id + "-soil"} cx="48%" cy="32%">
            <stop stopColor="#845337" />
            <stop offset="1" stopColor="#52301e" />
          </radialGradient>
          <linearGradient id={id + "-leaf"} x1="48%" x2="80%" y2="100%">
            <stop stopColor={foliage[0]} />
            <stop offset=".46" stopColor={foliage[1]} />
            <stop offset="1" stopColor={foliage[2]} />
          </linearGradient>
          <linearGradient id={id + "-petal"} x1="9%" y1="6%" x2="78%" y2="100%">
            <stop stopColor={petals[0]} />
            <stop offset=".48" stopColor={petals[1]} />
            <stop offset="1" stopColor={petals[2]} />
          </linearGradient>
          <linearGradient id={id + "-petal-back"} x2="55%" y2="100%">
            <stop stopColor={petals[1]} />
            <stop offset="1" stopColor={petals[2]} />
          </linearGradient>
        </defs>

        <ellipse cx="70" cy="148" rx="33" ry="5.5" fill="#704821" opacity=".13" />
        <ellipse cx="70" cy="146" rx="24" ry="3.5" fill="#704821" opacity=".15" />
        <path d="M46 108H94L88 139Q86 146 80 146H60Q54 146 52 139Z" fill={paint("clay")} />
        <path d="M53 117Q55 130 58 137" stroke="#ffd0a3" strokeWidth="3" strokeLinecap="round" opacity=".45" fill="none" />
        <ellipse cx="70" cy="107" rx="29" ry="9" fill={paint("rim")} />
        <ellipse cx="70" cy="106" rx="23.5" ry="5.8" fill={paint("soil")} />
        <path d="m53 105 3-1m6 4 2-1m12-3 3 1m5 2 2-1" stroke="#c58a59" strokeWidth="1.3" strokeLinecap="round" opacity=".55" />

        {level === 0 ? (
          <g>
            <ellipse cx="59" cy="105" rx="5.6" ry="2.1" fill={paint("leaf")} opacity=".77" />
            <ellipse cx="79" cy="106" rx="4.3" ry="1.6" fill={paint("leaf")} opacity=".63" />
            <path d="M56 105V100" stroke="#f2d6ad" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M52 100Q56 92 60 100Q57 102 52 100Z" fill="#ce8b62" />
            <g transform="translate(68 101) rotate(19)">
              <path d="M0-8C-9-6-7 4 0 6C7 4 9-6 0-8Z" fill="#946042" />
              <path d="M-2-6Q-6-3-4 2" stroke="#e0a578" strokeWidth="2" strokeLinecap="round" fill="none" />
            </g>
            <path d="M70 100Q69 93 70 86" stroke={stem} strokeWidth="1.8" fill="none" />
            <path d="M69 93Q56 91 56 82Q65 81 69 93ZM69 89Q71 79 81 79Q83 87 69 91Z" fill={paint("leaf")} />
          </g>
        ) : look.species === "cactus" ? (
          <Cactus level={level} paint={paint} shade={stem} wilted={wilted} />
        ) : (
          <g>
            <path d={stems[level]} stroke={look.species === "tulip" && !wilted ? "#58883b" : stem} strokeWidth="4.5" strokeLinecap="round" fill="none" />
            {leaves.map(([x, y, size]) => (
              <g key={y} transform={`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`}>
                <path d="M0 0C4-14 15-33 26-35C29-19 17-5 0 0Z" fill={paint("leaf")} />
                <path d="M4-4Q15-16 22-29" stroke="#e6ef9c" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".58" />
              </g>
            ))}
            {level === 4 && (
              <g transform="translate(73 47)">
                <path d="M0 10C-14 5-12-8 0-20C12-8 14 5 0 10Z" fill={paint("petal")} />
                <path d="M0 11C-6 8-12 4-12-3Q-4-1 0 6Q4-1 12-3C12 4 6 9 0 11Z" fill={paint("leaf")} />
                <path d="M-6-3Q-5-9-1-13" stroke="#fff2dd" strokeLinecap="round" strokeWidth="1.7" fill="none" opacity=".62" />
              </g>
            )}
            {level >= 5 && (
              <g transform={flowerAt}>
                <Blossom species={look.species} paint={paint} shade={petals[2]} stem={stem} />
              </g>
            )}
          </g>
        )}
        <path d="M41 107Q50 113 70 113T99 107L98 112Q95 120 70 120T42 112Z" fill={paint("rim")} />
        <path d="M44 111Q52 114 63 115" stroke="#ffe0b3" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".7" />
      </svg>
    </span>
  );
}
