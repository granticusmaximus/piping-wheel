// src/components/Wheel.tsx
import React from "react";
import { useGesture } from "@use-gesture/react";


type Side = "150" | "300";

/** --- Touch sensitivity tuning (adjust to taste) --- */
const ROTATION_GAIN = 0.65;       // lower = less sensitive (0.5..1.0 is typical)
const MIN_ANGULAR_STEP = 0.6;     // ignore jitter smaller than this many degrees
const EDGE_BIAS_MIN = 0.35;       // minimum bias when dragging near center

const EDGE_BIAS_MAX = 1.15;       // maximum bias when dragging at rim

/** Reference sizes to render (display only those present for the selected frame) */
const REFERENCE_SIZES = [
  "1/2", "3/4", "1", "1-1/4", "1-1/2", "2", "2-1/2", "3", "3-1/2", "4",
  "5", "6", "8", "10", "12", "14", "16", "18", "20", "22", "24", "26", "28", "30"
] as const;
type ReferenceSize = typeof REFERENCE_SIZES[number];

/** React state type helper for selected reference size */

/**
 * Optional per-frame metadata.
 * Populate with entries like:
 *   FRAME_METADATA["150"][0] = { "1/2": "Sch 40", "1": "Sch 80", ... };
 *   where the index is 0..35 (frameIndex), and keys are sizes from REFERENCE_SIZES.
 */
const FRAME_METADATA: Record<Side, Record<number, Partial<Record<ReferenceSize, string>>>> = {
  "150": {},
  "300": {},
};

/** Compute the shortest signed angular delta from a -> b, in degrees (-180..+180) */
function shortestAngleDelta(aDeg: number, bDeg: number): number {
  let d = bDeg - aDeg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}


const useFrames = (side: Side) => {
  // Preload both sides statically so Vite can analyze the globs at build time.
  const allFrames = React.useMemo(
    () => ({
      "150": import.meta.glob("/public/assets/150/*.jpg", {
        eager: true,
        as: "url",
      }) as Record<string, string>,
      "300": import.meta.glob("/public/assets/300/*.jpg", {
        eager: true,
        as: "url",
      }) as Record<string, string>,
    }),
    []
  );

  // Pick the correct side's map (path -> url)
  const selected = allFrames[side];

  // Convert to a sorted array by numeric prefix: 01_, 02_, ... 36_
  return React.useMemo(() => {
    const entries = Object.entries(selected);
    entries.sort((a, b) => {
      const na = a[0].match(/(\d{2})[_-]?/); // tolerate "01_", "01-", "01"
      const nb = b[0].match(/(\d{2})[_-]?/);
      const ia = na ? parseInt(na[1], 10) : 999;
      const ib = nb ? parseInt(nb[1], 10) : 999;
      return ia - ib;
    });
    return entries.map(([, url]) => url);
  }, [selected]);
};

export default function Wheel() {
  const [side, setSide] = React.useState<Side>("150");
  const frames = useFrames(side);

  // Selected reference size (e.g., "1/2", "2", "6", "30")
  const [selectedSize, setSelectedSize] = React.useState<ReferenceSize | null>(null);


  const [invertSpin, setInvertSpin] = React.useState(true); // flip drag direction if images feel reversed

  // Interaction state
  const [angle, setAngle] = React.useState(0);       // degrees, unbounded

  // Compute current frame index (10° per frame, 36 frames)
  const frameIndex = React.useMemo(() => {
    if (!frames.length) return 0;
    const norm = ((angle % 360) + 360) % 360; // 0..359.999
    const idx = Math.floor(norm / 10) % 36;   // 0..35
    return idx;
  }, [angle, frames.length]);

  // When side or frame changes, auto-pick the first size that has data (if any)
  React.useEffect(() => {
    const meta = FRAME_METADATA[side]?.[frameIndex] || {};
    const firstAvailable = REFERENCE_SIZES.find((s) => !!meta[s] && String(meta[s]).trim().length > 0) || null;
    setSelectedSize((prev) => (prev && meta[prev] ? prev : firstAvailable));
  }, [side, frameIndex]);

  // Gesture handling
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const lastAngleRef = React.useRef(angle);
  const prevPointerAngleRef = React.useRef<number | null>(null);

  const getAngleFromCenter = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const rad = Math.atan2(dy, dx);
    return (rad * 180) / Math.PI; // degrees [-180, 180]
  };

  const bind = useGesture(
    {
      onDragStart: ({ event, xy: [x, y] }) => {
        // Snapshot current angle so deltas are relative
        lastAngleRef.current = angle;
        prevPointerAngleRef.current = getAngleFromCenter(x, y);
        (event.target as HTMLElement).setPointerCapture?.((event as PointerEvent).pointerId);
      },
      onDrag: ({ buttons, xy: [x, y] }) => {
        if (buttons === 0) return;
        const currentPointerAngle = getAngleFromCenter(x, y);
        const prevPointerAngle = prevPointerAngleRef.current ?? currentPointerAngle;

        // Compute shortest signed delta to avoid wrap jumps
        let delta = shortestAngleDelta(prevPointerAngle, currentPointerAngle);

        // Edge bias: dragging nearer the rim should feel "stronger" than near the center
        const el = containerRef.current;
        let bias = 1;
        if (el) {
          const rect = el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = x - cx;
          const dy = y - cy;
          const r = Math.sqrt(dx * dx + dy * dy);         // distance from center
          const maxR = Math.min(rect.width, rect.height) / 2;
          const factor = Math.max(0, Math.min(1, r / maxR)); // 0 at center .. 1 at rim
          bias = EDGE_BIAS_MIN + factor * (EDGE_BIAS_MAX - EDGE_BIAS_MIN);
        }

        // Apply gain and bias to adjust sensitivity
        const adjusted = delta * ROTATION_GAIN * bias;
        const signed = adjusted * (invertSpin ? -1 : 1);

        // Ignore tiny jitters
        if (Math.abs(adjusted) >= MIN_ANGULAR_STEP) {
          setAngle((a) => a + signed);
          prevPointerAngleRef.current = currentPointerAngle;
        }
      },
      onDragEnd: () => {
        lastAngleRef.current = angle; // freeze the current base angle
        prevPointerAngleRef.current = null;
      },
    },
    { target: containerRef, eventOptions: { passive: false } }
  );

  React.useEffect(() => {
    // Initialize gestures
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    bind;
  }, [bind]);

  const lockOrientation = async (mode: "portrait" | "landscape") => {
    try {
      // Works best in installed PWA or fullscreen; mobile Safari is picky.
      // You can also prompt user to "Add to Home Screen" for reliable locking.
      // @ts-ignore
      if (screen.orientation?.lock) {
        // @ts-ignore
        await screen.orientation.lock(mode);
      } else {
        alert("Orientation lock requires full-screen or PWA mode on this device.");
      }
    } catch {
      alert("Orientation lock failed. Try installing as a PWA or entering full-screen.");
    }
  };

  return (
    <div className="flex flex-col justify-center items-center gap-6 px-4 py-12 w-full h-screen box-border text-center">
      {/* Controls */}
      <nav aria-label="Wheel controls" className="w-full max-w-5xl mx-auto">
        <div className="flex items-center justify-center gap-2 flex-wrap md:flex-nowrap overflow-x-auto px-3 py-2 rounded-md border border-neutral-700 bg-neutral-900/60 backdrop-blur text-center">
          <button onClick={() => setSide((s) => (s === "150" ? "300" : "150"))}>
            Switch Side ({side === "150" ? "→ 300 LB" : "→ 150 LB"})
          </button>
          <button onClick={() => setAngle(angle + 10)}>+10°</button>
          <button onClick={() => setAngle(angle - 10)}>-10°</button>
          <button onClick={() => setAngle(0)}>Zero Angle</button>
          <button onClick={() => setInvertSpin((v) => !v)}>
            {invertSpin ? "Spin: Reversed" : "Spin: Normal"}
          </button>
          <button onClick={() => lockOrientation("portrait")}>Lock Portrait</button>
          <button onClick={() => lockOrientation("landscape")}>Lock Landscape</button>

          {/* Size selector */}
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: 8 }}>
            <span style={{ opacity: 0.85, fontSize: 13 }}>Size</span>
            <select
              value={selectedSize ?? ""}
              onChange={(e) => setSelectedSize((e.target.value || null) as ReferenceSize | null)}
              style={{ padding: "4px 6px", background: "#0e0e0e", color: "#eaeaea", border: "1px solid #2a2a2a", borderRadius: 6 }}
            >
              <option value="">(auto)</option>
              {REFERENCE_SIZES.map((s) => {
                const has = !!(FRAME_METADATA[side]?.[frameIndex]?.[s]);
                return (
                  <option key={s} value={s} disabled={!has}>
                    {s}&quot; {has ? "" : "(—)"}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
      </nav>

      {/* Wheel viewport */}
      <div
        ref={containerRef}
        style={{
          touchAction: "none",
          userSelect: "none",
          width: "min(92vw, 92vh)",
          height: "min(92vw, 92vh)",
          position: "relative",
          overflow: "hidden",
          borderRadius: "50%",
          border: "1px solid #ddd",
          background: "#111",
        }}
      >
        {/* The current frame */}
        {frames.length > 0 && (
          <img
            src={frames[frameIndex]}
            alt={`Wheel ${side} frame ${frameIndex + 1}`}
            draggable={false}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: 'translate(-50%, -50%)',
              width: "100%",
              height: "100%",
              objectFit: "contain",
              imageRendering: "auto",
              willChange: "transform",
            }}
          />
        )}
      </div>

      <small style={{ opacity: 0.75 }}>
        Drag around the circle to spin. Infinite spin supported.
      </small>
    </div>
  );
}