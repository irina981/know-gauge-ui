import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { PaneWidthState } from './usePaneWidth';

const KEY_STEP = 16;

/**
 * The vertical divider on the right of a pane: drag it, or focus it and use the arrow keys; a double-click resets
 * the width. `className` places it; `paneRef` is the pane it resizes, measured because a narrow window may show it
 * narrower than the chosen width.
 */
export function PaneResizer({
  label,
  state,
  paneRef,
  className,
}: {
  /** What is resized, e.g. "the topic tree". */
  label: string;
  state: PaneWidthState;
  paneRef: RefObject<HTMLElement>;
  className?: string;
}) {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  const paneWidth = () => paneRef.current?.getBoundingClientRect().width ?? state.width;
  const widthAt = (clientX: number) => drag.current!.startWidth + clientX - drag.current!.startX;

  // Pointer capture keeps the drag going when the pointer leaves the divider.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: paneWidth() };
    state.setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current && event.clientX !== drag.current.startX) state.change(widthAt(event.clientX), false);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    // A click without a move keeps the width as it is.
    if (event.clientX !== drag.current.startX) state.change(widthAt(event.clientX), true);
    drag.current = null;
    state.setDragging(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowLeft' ? -KEY_STEP : event.key === 'ArrowRight' ? KEY_STEP : 0;
    if (step === 0) return;
    event.preventDefault();
    state.change(paneWidth() + step, true);
  };

  return (
    <div
      className={`kg-pane-resizer ${className ?? ''}`}
      data-dragging={state.dragging || undefined}
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label}`}
      aria-valuemin={state.min}
      aria-valuemax={state.max}
      aria-valuenow={state.width}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => state.change(null, true)}
      onKeyDown={onKeyDown}
    />
  );
}
