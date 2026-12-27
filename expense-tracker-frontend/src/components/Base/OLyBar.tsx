interface Props {
  /** Phần trăm đã dùng, có thể trên 100. */
  percent: number;
  label: string;
}

const CELLS = 20;

/**
 * Thanh tiến độ đếm bằng ô. Trong mức: cả thanh là ngân sách, 1 ô = 5%.
 * Vượt mức: cả thanh là số đã chi, vạch đậm là ngân sách, chỉ phần vượt màu đỏ.
 */
export default function OLyBar({ percent, label }: Props) {
  const value = Math.max(percent, 0);
  const over = value > 100;
  const within = over ? (100 / value) * 100 : value;

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(100, Math.round(value))}
      aria-valuenow={Math.round(value)}
      aria-valuetext={`${Math.round(value)}%`}
      className={`relative h-3.5 overflow-hidden border border-line ${over ? "bg-danger" : "bg-surface"}`}
    >
      {/* Nền surface bên dưới để màu tím không pha với nền đỏ. */}
      <div className="h-full bg-surface" style={{ width: `${within}%` }}>
        <div className="h-full bg-primary/70" />
      </div>
      <div
        className="absolute inset-0 grid divide-x divide-line"
        style={{ gridTemplateColumns: `repeat(${CELLS}, 1fr)` }}
      >
        {Array.from({ length: CELLS }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      {over && (
        <span
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink"
          style={{ left: `${within}%` }}
        />
      )}
    </div>
  );
}
