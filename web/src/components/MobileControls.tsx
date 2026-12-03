import React, { useRef, useState } from "react";

interface MobileControlsProps {
  onMove: (dir: { dx: number; dy: number }) => void;
  onDash: () => void;
}

const ArrowIcon: React.FC<{ dir: "up" | "down" | "left" | "right" }> = ({ dir }) => {
  const rotate =
    dir === "up" ? 0 : dir === "right" ? 90 : dir === "down" ? 180 : 270;
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 12 12"
      style={{
        display: "block",
        margin: "0 auto",
        transform: `rotate(${rotate}deg)`,
        imageRendering: "pixelated",
      }}
    >
      <rect x="5" y="2" width="2" height="2" fill="currentColor" />
      <rect x="3" y="4" width="6" height="2" fill="currentColor" />
      <rect x="2" y="6" width="8" height="2" fill="currentColor" />
      <rect x="5" y="8" width="2" height="2" fill="currentColor" />
    </svg>
  );
};

const BoltIcon: React.FC = () => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 12 12"
    style={{ display: "block", margin: "0 auto", imageRendering: "pixelated" }}
  >
    <rect x="6" y="1" width="3" height="2" fill="currentColor" />
    <rect x="4" y="3" width="3" height="2" fill="currentColor" />
    <rect x="2" y="5" width="7" height="2" fill="currentColor" />
    <rect x="5" y="7" width="3" height="2" fill="currentColor" />
    <rect x="3" y="9" width="3" height="2" fill="currentColor" />
  </svg>
);

export const MobileControls: React.FC<MobileControlsProps> = ({
  onMove,
  onDash,
}) => {
  const [mode, setMode] = useState<"dpad" | "joystick">("dpad");
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const padRef = useRef<HTMLDivElement | null>(null);
  const maxR = 34;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    if (dist < 6) {
      setKnob({ x: 0, y: 0 });
      onMove({ dx: 0, dy: 0 });
      return;
    }
    const clamped = Math.min(maxR, dist);
    const nx = rawX / dist;
    const ny = rawY / dist;
    setKnob({ x: nx * clamped, y: ny * clamped });
    onMove({ dx: nx, dy: ny });
  };

  const resetStick = () => {
    setKnob({ x: 0, y: 0 });
    onMove({ dx: 0, dy: 0 });
  };

  return (
    <div className="mobile-controls-wrap">
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: 4,
        }}
      >
        <button
          className="btn"
          style={{ padding: "4px 8px", fontSize: 8 }}
          onClick={() => {
            resetStick();
            setMode((m) => (m === "dpad" ? "joystick" : "dpad"));
          }}
        >
          {mode === "dpad" ? "SWITCH TO JOYSTICK" : "SWITCH TO D-PAD"}
        </button>
      </div>

      <div className="mobile-controls">
        {/* Left: Dash Action Button */}
        <button
          className="btn btn-gold mobile-dash-btn"
          aria-label="Dash"
          onTouchStart={(e) => {
            e.preventDefault();
            onDash();
          }}
          onClick={onDash}
        >
          <BoltIcon />
        </button>

        {/* Right: D-Pad OR Analog Joystick */}
        {mode === "dpad" ? (
          <div className="mobile-dpad">
            <div />
            <button
              className="btn"
              aria-label="Up"
              style={{ padding: 0 }}
              onTouchStart={(e) => {
                e.preventDefault();
                onMove({ dx: 0, dy: -1 });
              }}
              onTouchEnd={() => onMove({ dx: 0, dy: 0 })}
              onTouchCancel={() => onMove({ dx: 0, dy: 0 })}
              onMouseDown={() => onMove({ dx: 0, dy: -1 })}
              onMouseUp={() => onMove({ dx: 0, dy: 0 })}
              onMouseLeave={() => onMove({ dx: 0, dy: 0 })}
            >
              <ArrowIcon dir="up" />
            </button>
            <div />
            <button
              className="btn"
              aria-label="Left"
              style={{ padding: 0 }}
              onTouchStart={(e) => {
                e.preventDefault();
                onMove({ dx: -1, dy: 0 });
              }}
              onTouchEnd={() => onMove({ dx: 0, dy: 0 })}
              onTouchCancel={() => onMove({ dx: 0, dy: 0 })}
              onMouseDown={() => onMove({ dx: -1, dy: 0 })}
              onMouseUp={() => onMove({ dx: 0, dy: 0 })}
              onMouseLeave={() => onMove({ dx: 0, dy: 0 })}
            >
              <ArrowIcon dir="left" />
            </button>
            <button
              className="btn"
              aria-label="Down"
              style={{ padding: 0 }}
              onTouchStart={(e) => {
                e.preventDefault();
                onMove({ dx: 0, dy: 1 });
              }}
              onTouchEnd={() => onMove({ dx: 0, dy: 0 })}
              onTouchCancel={() => onMove({ dx: 0, dy: 0 })}
              onMouseDown={() => onMove({ dx: 0, dy: 1 })}
              onMouseUp={() => onMove({ dx: 0, dy: 0 })}
              onMouseLeave={() => onMove({ dx: 0, dy: 0 })}
            >
              <ArrowIcon dir="down" />
            </button>
            <button
              className="btn"
              aria-label="Right"
              style={{ padding: 0 }}
              onTouchStart={(e) => {
                e.preventDefault();
                onMove({ dx: 1, dy: 0 });
              }}
              onTouchEnd={() => onMove({ dx: 0, dy: 0 })}
              onTouchCancel={() => onMove({ dx: 0, dy: 0 })}
              onMouseDown={() => onMove({ dx: 1, dy: 0 })}
              onMouseUp={() => onMove({ dx: 0, dy: 0 })}
              onMouseLeave={() => onMove({ dx: 0, dy: 0 })}
            >
              <ArrowIcon dir="right" />
            </button>
          </div>
        ) : (
          <div
            ref={padRef}
            onTouchStart={(e) => {
              e.preventDefault();
              const t = e.touches[0];
              if (t) updateStick(t.clientX, t.clientY);
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              const t = e.touches[0];
              if (t) updateStick(t.clientX, t.clientY);
            }}
            onTouchEnd={resetStick}
            onTouchCancel={resetStick}
            style={{
              width: 118,
              height: 118,
              border: "3px solid #F2E8D5",
              background: "#1B191D",
              boxShadow: "4px 4px 0 #000000",
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              touchAction: "none",
            }}
          >
            {/* Crosshair lines */}
            <div
              style={{
                position: "absolute",
                width: "100%",
                height: 2,
                background: "#2A2730",
              }}
            />
            <div
              style={{
                position: "absolute",
                height: "100%",
                width: 2,
                background: "#2A2730",
              }}
            />
            {/* Gold Joystick Puck */}
            <div
              style={{
                width: 44,
                height: 44,
                background: "#E5A93C",
                border: "3px solid #121113",
                boxShadow: "2px 2px 0 #000000",
                transform: `translate(${knob.x}px, ${knob.y}px)`,
                pointerEvents: "none",
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
