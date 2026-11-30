import { useRef, useState, type PointerEvent, type ReactNode } from "react";

interface SplitPaneProps {
  left: ReactNode;
  right: ReactNode;
  initialLeftPercent?: number;
  minPercent?: number;
}

export function SplitPane({
  left,
  right,
  initialLeftPercent = 50,
  minPercent = 20,
}: SplitPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [leftPercent, setLeftPercent] = useState(initialLeftPercent);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!draggingRef.current || !container) return;

    const rect = container.getBoundingClientRect();
    const percent = ((event.clientX - rect.left) / rect.width) * 100;
    setLeftPercent(Math.min(100 - minPercent, Math.max(minPercent, percent)));
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <div ref={containerRef} className="split-pane">
      <div className="split-pane__panel" style={{ width: `${leftPercent}%` }}>
        {left}
      </div>
      <div
        className="split-pane__handle"
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={Math.round(leftPercent)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      />
      <div className="split-pane__panel split-pane__panel--right">{right}</div>
    </div>
  );
}