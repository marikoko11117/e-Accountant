import React, { useState, useRef, useEffect } from 'react';
import {
  GripHorizontal,
  Minimize2,
  Maximize2,
  X,
  PanelLeft,
  PanelRight,
  PanelTop,
  PanelBottom,
  Move,
} from 'lucide-react';

export type DockPosition = 'left' | 'right' | 'top' | 'bottom' | 'floating';

export interface PanelLayoutState {
  dock: DockPosition;
  minimized: boolean;
  closed: boolean;
  x: number;
  y: number;
  width: number;
  height?: number;
}

interface DockablePanelProps {
  id: string;
  title: string;
  pillLabel: string;
  icon?: React.ReactNode;
  state: PanelLayoutState;
  onChangeState: (next: PanelLayoutState) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  headerActions?: React.ReactNode;
  showMinimizedPill?: boolean;
  children: React.ReactNode;
}

export const DockablePanel: React.FC<DockablePanelProps> = ({
  title,
  pillLabel,
  icon,
  state,
  onChangeState,
  containerRef,
  headerActions,
  showMinimizedPill = false,
  children,
}) => {
  const [dragging, setDragging] = useState(false);
  const [dragPreviewPos, setDragPreviewPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverEdge, setHoverEdge] = useState<DockPosition | null>(null);
  const [showDockMenu, setShowDockMenu] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef(state);
  const hoverEdgeRef = useRef<DockPosition | null>(null);
  const dragPreviewPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!dragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      const origin = dragStartRef.current;
      const container = containerRef.current;
      if (!origin || !container) return;

      const rect = container.getBoundingClientRect();
      const panelWidth = panelRef.current?.offsetWidth || stateRef.current.width || 340;
      const panelHeight = panelRef.current?.offsetHeight || 360;

      const rawX = origin.startX + (e.clientX - origin.pointerX);
      const rawY = origin.startY + (e.clientY - origin.pointerY);

      const clampedX = Math.round(
        Math.max(8, Math.min(Math.max(8, rect.width - panelWidth - 8), rawX))
      );
      const clampedY = Math.round(
        Math.max(8, Math.min(Math.max(8, rect.height - Math.min(panelHeight, 260) - 8), rawY))
      );

      // Edge snap zone detection (56px from workspace edges)
      const relPointerX = e.clientX - rect.left;
      const relPointerY = e.clientY - rect.top;
      let edge: DockPosition | null = null;
      if (relPointerX < 56) edge = 'left';
      else if (rect.width - relPointerX < 56) edge = 'right';
      else if (relPointerY < 56) edge = 'top';
      else if (rect.height - relPointerY < 56) edge = 'bottom';

      const nextPos = { x: clampedX, y: clampedY };
      dragPreviewPosRef.current = nextPos;
      hoverEdgeRef.current = edge;
      setDragPreviewPos(nextPos);
      setHoverEdge(edge);
    };

    const handlePointerUp = () => {
      const finalEdge = hoverEdgeRef.current;
      const finalPos = dragPreviewPosRef.current;
      const currentState = stateRef.current;

      setDragging(false);
      setDragPreviewPos(null);
      setHoverEdge(null);
      dragStartRef.current = null;
      hoverEdgeRef.current = null;
      dragPreviewPosRef.current = null;

      if (finalEdge && finalEdge !== 'floating') {
        onChangeState({
          ...currentState,
          dock: finalEdge,
          minimized: false,
          closed: false,
        });
      } else if (finalPos) {
        onChangeState({
          ...currentState,
          dock: 'floating',
          minimized: false,
          closed: false,
          x: finalPos.x,
          y: finalPos.y,
        });
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragging, onChangeState, containerRef]);

  // Only the visible header drag handle initiates movement so body controls are never accidentally dragged.
  const handleGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const container = containerRef.current;
    const panel = panelRef.current;
    let startX = state.x;
    let startY = state.y;

    if (container && panel && state.dock !== 'floating') {
      const cRect = container.getBoundingClientRect();
      const pRect = panel.getBoundingClientRect();
      startX = Math.max(8, Math.round(pRect.left - cRect.left));
      startY = Math.max(8, Math.round(pRect.top - cRect.top));
    }

    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX,
      startY,
    };
    const initPos = { x: startX, y: startY };
    dragPreviewPosRef.current = initPos;
    setDragPreviewPos(initPos);
    setDragging(true);
    setShowDockMenu(false);
  };

  const dockOptions: Array<{ id: DockPosition; label: string; icon: React.ReactNode }> = [
    { id: 'left', label: 'Dock Left', icon: <PanelLeft className="w-3.5 h-3.5" /> },
    { id: 'right', label: 'Dock Right', icon: <PanelRight className="w-3.5 h-3.5" /> },
    { id: 'top', label: 'Dock Top', icon: <PanelTop className="w-3.5 h-3.5" /> },
    { id: 'bottom', label: 'Dock Bottom', icon: <PanelBottom className="w-3.5 h-3.5" /> },
    { id: 'floating', label: 'Float Panel', icon: <Move className="w-3.5 h-3.5" /> },
  ];

  // Keep panel children mounted when closed or minimized (via hidden class) so unsaved work is always preserved!
  const isActivelyFloating =
    !state.minimized && !state.closed && (Boolean(dragPreviewPos) || state.dock === 'floating');
  const activeX = dragPreviewPos ? dragPreviewPos.x : state.x;
  const activeY = dragPreviewPos ? dragPreviewPos.y : state.y;

  const floatingStyle: React.CSSProperties = isActivelyFloating
    ? {
        position: 'absolute',
        left: `${Math.max(8, activeX)}px`,
        top: `${Math.max(8, activeY)}px`,
        width: `${Math.min(state.width || 360, 440)}px`,
        maxWidth: 'calc(100% - 16px)',
        zIndex: dragging ? 45 : 35,
      }
    : {};

  return (
    <>
      {/* Snap edge indicator while dragging near a workspace edge */}
      {dragging && hoverEdge && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-dropdown rounded-2xl border-2 border-dashed border-brand-500 bg-brand-500/10 flex items-center justify-center text-xs font-bold text-brand-700 dark:text-brand-300 ${
            hoverEdge === 'left'
              ? 'left-2 top-2 bottom-2 w-24'
              : hoverEdge === 'right'
              ? 'right-2 top-2 bottom-2 w-24'
              : hoverEdge === 'top'
              ? 'top-2 left-2 right-2 h-16'
              : 'bottom-2 left-2 right-2 h-16'
          }`}
        >
          <span>Dock {hoverEdge}</span>
        </div>
      )}

      {/* Optional inline minimized pill (parent launcher bar handles this by default) */}
      {showMinimizedPill && !state.closed && state.minimized && (
        <button
          type="button"
          onClick={() => onChangeState({ ...state, minimized: false })}
          className="neo-btn px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap"
          title={`Expand ${title}`}
        >
          {icon}
          <span>{pillLabel}</span>
          <Maximize2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
        </button>
      )}

      {/* Expanded panel (hidden when closed or minimized so internal child state never unmounts) */}
      <div
        ref={panelRef}
        style={floatingStyle}
        className={`neo-card flex flex-col overflow-hidden ${
          state.closed || state.minimized ? 'hidden' : 'flex'
        } ${
          isActivelyFloating
            ? 'shadow-2xl max-h-[560px]'
            : state.dock === 'left' || state.dock === 'right'
            ? 'w-full xl:w-[340px] shrink-0 max-h-[760px]'
            : 'w-full max-h-[420px]'
        } ${dragging ? 'ring-2 ring-brand-500 cursor-grabbing select-none' : ''}`}
      >
        {/* Header Bar with Explicit Drag Handle */}
        <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onPointerDown={handleGripPointerDown}
              aria-label={`Drag handle for ${title}`}
              title="Drag to move or dock near workspace edges"
              className="p-1.5 -ml-1 text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 cursor-grab active:cursor-grabbing touch-none shrink-0"
            >
              <GripHorizontal className="w-4 h-4" />
            </button>
            {icon && <span className="text-brand-600 dark:text-brand-400 shrink-0">{icon}</span>}
            <h4 className="text-xs font-display font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h4>
          </div>

          <div className="flex items-center gap-1 shrink-0 relative">
            {headerActions}

            <button
              type="button"
              onClick={() => setShowDockMenu((v) => !v)}
              aria-label={`Dock options for ${title}`}
              title="Dock or float panel"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <Move className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowDockMenu(false);
                onChangeState({ ...state, minimized: true });
              }}
              aria-label={`Minimize ${title}`}
              title="Minimize to pill"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowDockMenu(false);
                onChangeState({ ...state, closed: true });
              }}
              aria-label={`Close ${title}`}
              title="Close panel (keeps your work)"
              className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            {showDockMenu && (
              <div className="absolute right-0 top-full mt-1.5 z-dropdown w-40 neo-card p-1.5 space-y-1 border border-slate-200 dark:border-slate-700">
                {dockOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setShowDockMenu(false);
                      onChangeState({
                        ...state,
                        dock: opt.id,
                        minimized: false,
                        closed: false,
                      });
                    }}
                    className={`w-full px-2.5 py-1.5 text-left text-xs font-medium inline-flex items-center gap-2 rounded-lg transition-colors ${
                      state.dock === opt.id
                        ? 'bg-brand-600 text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Panel Body (never initiates drag) */}
        <div className="p-3.5 flex-1 overflow-y-auto">{children}</div>
      </div>
    </>
  );
};
