"use client";

interface QrMatrixSvgProps {
  value: string;
  size?: number;
}

// Deterministic visual finder + data matrix for receipt preview tickets (sized per R-40).
export function QrMatrixSvg({ value, size = 112 }: QrMatrixSvgProps) {
  const cells = 15;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  function isFinder(r: number, c: number) {
    const topLeft = r < 4 && c < 4;
    const topRight = r < 4 && c >= cells - 4;
    const bottomLeft = r >= cells - 4 && c < 4;
    return topLeft || topRight || bottomLeft;
  }

  function isFinderDark(r: number, c: number) {
    const lr = r >= cells - 4 ? r - (cells - 4) : r;
    const lc = c >= cells - 4 ? c - (cells - 4) : c;
    if (lr === 0 || lr === 3 || lc === 0 || lc === 3) return true;
    return lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2;
  }

  const rects: { r: number; c: number }[] = [];
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isFinder(r, c)) {
        if (isFinderDark(r, c)) rects.push({ r, c });
        continue;
      }
      const seed = Math.imul(hash ^ (r * 31 + c * 17), 2246822519);
      const charBit =
        value.charCodeAt((r * cells + c) % Math.max(1, value.length)) & 1;
      if (((seed >>> 3) & 1) ^ charBit) {
        rects.push({ r, c });
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cells + 2} ${cells + 2}`}
      role="img"
      aria-label={`Kode QR struk untuk token ${value.slice(0, 12)}`}
      className="rounded border-[1.5px] border-[var(--border-strong)] bg-white p-1"
    >
      <rect width={cells + 2} height={cells + 2} fill="#FFFFFF" />
      {rects.map(({ r, c }) => (
        <rect
          key={`${r}-${c}`}
          x={c + 1}
          y={r + 1}
          width={1}
          height={1}
          fill="#1F1A17"
        />
      ))}
    </svg>
  );
}
