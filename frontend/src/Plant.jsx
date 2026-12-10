import React from "react";

function FlowerArt({ stage }) {
  switch (stage) {
    case 0: // Seed
      return (
        <svg viewBox="0 0 100 110" width="100%" height="100%">
          <path d="M50 30 Q 56 38 50 45 Q 44 38 50 30" fill="#94578b" />
          <path d="M50 55 L50 62 M46 58 L50 62 L54 58" stroke="#dce0e3" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 1: // Sprout
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          <path d="M50 70 L50 60" stroke="#7cb42b" strokeWidth="4" strokeLinecap="round" />
          <path d="M50 62 Q 45 55 42 60 Q 45 64 50 62" fill="#93d334" />
          <path d="M50 60 Q 55 53 58 58 Q 55 62 50 60" fill="#93d334" />
          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 2: // Small plant
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          <path d="M50 70 L50 45" stroke="#7cb42b" strokeWidth="5" strokeLinecap="round" />
          <path d="M50 58 Q 38 48 35 58 Q 42 64 50 58" fill="#93d334" />
          <path d="M50 52 Q 62 42 65 52 Q 58 58 50 52" fill="#93d334" />
          <path d="M50 45 Q 40 38 42 45 Q 46 48 50 45" fill="#93d334" />
          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 3: // Big plant
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          <path d="M50 70 L50 35" stroke="#7cb42b" strokeWidth="5" strokeLinecap="round" />
          <path d="M50 58 Q 35 48 32 58 Q 42 64 50 58" fill="#93d334" />
          <path d="M50 52 Q 65 42 68 52 Q 58 58 50 52" fill="#93d334" />
          <path d="M50 42 Q 38 32 35 42 Q 42 48 50 42" fill="#93d334" />
          <path d="M50 36 Q 62 26 65 36 Q 58 42 50 36" fill="#93d334" />
          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 4: // Budding
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          <path d="M50 70 L50 35" stroke="#7cb42b" strokeWidth="5" strokeLinecap="round" />
          <path d="M50 58 Q 35 48 32 58 Q 42 64 50 58" fill="#93d334" />
          <path d="M50 52 Q 65 42 68 52 Q 58 58 50 52" fill="#93d334" />
          <path d="M50 42 Q 38 32 35 42 Q 42 48 50 42" fill="#93d334" />
          <path d="M50 36 Q 62 26 65 36 Q 58 42 50 36" fill="#93d334" />

          {/* Bud */}
          <path d="M50 35 Q 45 20 50 15 Q 55 20 50 35" fill="#fbb303" />
          <path d="M50 35 Q 45 25 50 25 Q 55 25 50 35" fill="#93d334" />

          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 5: // Half-bloom
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          <path d="M50 70 L50 35" stroke="#7cb42b" strokeWidth="5" strokeLinecap="round" />
          <path d="M50 58 Q 35 48 32 58 Q 42 64 50 58" fill="#93d334" />
          <path d="M50 52 Q 65 42 68 52 Q 58 58 50 52" fill="#93d334" />
          <path d="M50 42 Q 38 32 35 42 Q 42 48 50 42" fill="#93d334" />

          {/* Half-bloom petals */}
          <circle cx="50" cy="30" r="16" fill="#fbb303" />
          <circle cx="36" cy="22" r="10" fill="#fbb303" />
          <circle cx="64" cy="22" r="10" fill="#fbb303" />
          <circle cx="50" cy="14" r="10" fill="#fbb303" />
          <circle cx="50" cy="30" r="8" fill="#ffffff" />

          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 6: // Fully bloomed
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          <path d="M50 70 L50 45" stroke="#7cb42b" strokeWidth="5" strokeLinecap="round" />
          <path d="M50 58 Q 38 48 35 58 Q 42 64 50 58" fill="#93d334" />
          <path d="M50 52 Q 62 42 65 52 Q 58 58 50 52" fill="#93d334" />

          {/* Flower Petals (Orange) */}
          <circle cx="50" cy="30" r="16" fill="#fbb303" />
          <circle cx="36" cy="22" r="10" fill="#fbb303" />
          <circle cx="64" cy="22" r="10" fill="#fbb303" />
          <circle cx="34" cy="38" r="10" fill="#fbb303" />
          <circle cx="66" cy="38" r="10" fill="#fbb303" />
          <circle cx="50" cy="14" r="10" fill="#fbb303" />
          <circle cx="50" cy="46" r="10" fill="#fbb303" />
          <circle cx="50" cy="30" r="8" fill="#ffffff" />

          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    case 7: // Withered
      return (
        <svg viewBox="0 0 100 120" width="100%" height="100%">
          {/* Droopy Stem */}
          <path d="M50 70 Q 50 50 70 45" stroke="#8a8a5c" strokeWidth="5" strokeLinecap="round" fill="none" />
          {/* Droopy Leaves */}
          <path d="M50 60 Q 60 65 55 75 Q 45 65 50 60" fill="#8a8a5c" />

          {/* Withered Flower */}
          <g transform="translate(20, 15)">
            <circle cx="50" cy="30" r="16" fill="#d9b650" />
            <circle cx="36" cy="22" r="10" fill="#d9b650" />
            <circle cx="64" cy="22" r="10" fill="#d9b650" />
            <circle cx="34" cy="38" r="10" fill="#d9b650" />
            <circle cx="66" cy="38" r="10" fill="#d9b650" />
            <circle cx="50" cy="14" r="10" fill="#d9b650" />
            <circle cx="50" cy="46" r="10" fill="#d9b650" />
            <circle cx="50" cy="30" r="8" fill="#e6e3dc" />
          </g>

          <path d="M32 80 L68 80 L62 105 L38 105 Z" fill="#7a5438" />
          <path d="M28 70 L72 70 L72 80 L28 80 Z" fill="#66462f" />
        </svg>
      );
    default:
      return null;
  }
}

export default function Plant({ level = 2, large = false }) {
  return (
    <span aria-hidden="true" className={"plant" + (large ? " large" : "")}>
      <FlowerArt stage={level} />
    </span>
  );
}
