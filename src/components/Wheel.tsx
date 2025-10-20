// src/components/Wheel.tsx
import React from "react";
import { useGesture } from "@use-gesture/react";


type Side = "150" | "300";

/** --- Touch sensitivity tuning (adjust to taste) --- */
const ROTATION_GAIN = 0.65;       // lower = less sensitive (0.5..1.0 is typical)
const MIN_ANGULAR_STEP = 0.6;     // ignore jitter smaller than this many degrees
const EDGE_BIAS_MIN = 0.35;       // minimum bias when dragging near center
const EDGE_BIAS_MAX = 1.15;       // maximum bias when dragging at rim

/** Compute the shortest signed angular delta from a -> b, in degrees (-180..+180) */
function shortestAngleDelta(aDeg: number, bDeg: number): number {
  let d = bDeg - aDeg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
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

  const [invertSpin, setInvertSpin] = React.useState(true); // flip drag direction if images feel reversed

  // Interaction state
  const [angle, setAngle] = React.useState(0);       // degrees, unbounded
  const [scale, setScale] = React.useState(1);       // zoom
  const [offset, setOffset] = React.useState({ x: 0, y: 0 }); // panning while zoomed

  // Compute current frame index (10° per frame, 36 frames)
  const frameIndex = React.useMemo(() => {
    if (!frames.length) return 0;
    const norm = ((angle % 360) + 360) % 360; // 0..359.999
    const idx = Math.floor(norm / 10) % 36;   // 0..35
    return idx;
  }, [angle, frames.length]);

  // Gesture handling
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const lastAngleRef = React.useRef(angle);
  const prevPointerAngleRef = React.useRef<number | null>(null);
  const pinchStartScaleRef = React.useRef<number>(1);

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
      onDrag: ({ buttons, movement: [mx, my], xy: [x, y] }) => {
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
        // While zoomed, allow slight pan (two-finger drag handled in onPinch; one-finger drag rotates)
        if (scale > 1) {
          setOffset((o) => ({ x: o.x + mx * 0.2, y: o.y + my * 0.2 }));
        }
      },
      onDragEnd: () => {
        lastAngleRef.current = angle; // freeze the current base angle
        prevPointerAngleRef.current = null;
      },
      onPinchStart: () => {
        // Snapshot starting scale to make pinch behavior stable on mobile
        pinchStartScaleRef.current = scale;
      },
      onPinch: ({ da: [distanceFactor], origin: [ox, oy], event }) => {
        // On mobile Safari/Chrome, prevent page zoom/scroll during pinch
        event?.preventDefault?.();

        // Use starting scale * distanceFactor for smooth scaling
        const nextScale = clamp(pinchStartScaleRef.current * (distanceFactor > 0 ? distanceFactor : 1), 1, 4);
        setScale(nextScale);

        // Pan slightly toward pinch origin for a more natural feel
        setOffset((o) => ({
          x: o.x + (ox - window.innerWidth / 2) * 0.003,
          y: o.y + (oy - window.innerHeight / 2) * 0.003,
        }));
      },
      onWheel: ({ event, delta: [, dy] }) => {
        // Wheel to zoom (desktop)
        event.preventDefault();
        setScale((s) => {
          const next = s * (dy > 0 ? 0.95 : 1.05);
          return Math.min(4, Math.max(1, next));
        });
      },
      onDoubleClick: () => {
        // Double-tap/click to toggle zoom
        setScale((s) => (s === 1 ? 2 : 1));
        if (scale === 1) setOffset({ x: 0, y: 0 });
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

  const resetView = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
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
          <button onClick={() => setScale((s) => Math.min(4, s * 1.1))}>Zoom In</button>
          <button onClick={() => setScale((s) => Math.max(1, s / 1.1))}>Zoom Out</button>
          <button onClick={resetView}>Reset View</button>
          <button onClick={() => lockOrientation("portrait")}>Lock Portrait</button>
          <button onClick={() => lockOrientation("landscape")}>Lock Landscape</button>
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
              transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              imageRendering: "auto",
              willChange: "transform",
            }}
          />
        )}
      </div>

      {/* Selection / status panel */}
      <div
        style={{
          marginTop: "12px",
          padding: "10px 14px",
          borderRadius: "8px",
          border: "1px solid #ddd",
          background: "#1a1a1a",
          color: "#eaeaea",
          width: "min(92vw, 600px)",
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Wheel Status</div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 16, fontSize: 14 }}>
          <span>Side: {side === "150" ? "150 LB" : "300 LB"}</span>
          <span>Position: {frameIndex + 1}/36</span>
          <span>Angle: {Math.round((((angle % 360) + 360) % 360))}°</span>
          <span>Zoom: {scale.toFixed(2)}×</span>
        </div>
      </div>

      <small style={{ opacity: 0.75 }}>
        Drag around the circle to spin. Pinch/scroll to zoom. Double-tap toggles zoom. Infinite spin supported.
      </small>
    </div>
  );
}