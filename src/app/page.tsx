"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AuthForm from "@/app/auth/AuthForm";
import { supabase } from "@/lib/supabaseClient";
import type { Card, Column } from "@/lib/types";
import { getBoardData, getOrCreateBoard, updateCardPosition } from "@/lib/kanban";

type ColumnState = Column & { cards: Card[] };

export default function Home() {
  const queryClient = useQueryClient();
  const [sessionReady, setSessionReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const [activeColumn, setActiveColumn] = useState<ColumnState | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSessionReady(true);
        setHasSession(Boolean(data.session));
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN") {
        setHasSession(Boolean(session));
        queryClient.invalidateQueries({ queryKey: ["board"] });
        queryClient.invalidateQueries({ queryKey: ["board-data"] });
      }
      if (event === "SIGNED_OUT") {
        setHasSession(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const { data: board, isLoading: boardLoading } = useQuery({
    queryKey: ["board"],
    queryFn: getOrCreateBoard,
    enabled: sessionReady && hasSession,
  });

  const { data: boardData, isLoading: dataLoading } = useQuery({
    queryKey: ["board-data"],
    queryFn: getBoardData,
    enabled: sessionReady && hasSession && Boolean(board),
  });

  const [columns, setColumns] = useState<ColumnState[]>([]);

  useEffect(() => {
    if (boardData?.columns) {
      setColumns(boardData.columns);
    }
  }, [boardData]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );

  const cardLookup = useMemo(() => {
    const map = new Map<string, Card>();
    columns.forEach((column) => {
      column.cards.forEach((card) => map.set(card.id, card));
    });
    return map;
  }, [columns]);

  const columnLookup = useMemo(() => {
    const map = new Map<string, ColumnState>();
    columns.forEach((column) => map.set(column.id, column));
    return map;
  }, [columns]);

  const updateCardMutation = useMutation({
    mutationFn: updateCardPosition,
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ["board-data"] });
    },
  });

  const handleDragStart = (event: { active: { id: string } }) => {
    const activeId = String(event.active.id);
    if (activeId.startsWith("card:")) {
      const cardId = activeId.replace("card:", "");
      setActiveCard(cardLookup.get(cardId) ?? null);
    }
    if (activeId.startsWith("column:")) {
      const columnId = activeId.replace("column:", "");
      setActiveColumn(columnLookup.get(columnId) ?? null);
    }
  };

  const handleDragEnd = (event: {
    active: { id: string };
    over: { id: string } | null;
  }) => {
    const { active, over } = event;
    setActiveCard(null);
    setActiveColumn(null);

    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    if (activeId.startsWith("column:") && overId.startsWith("column:")) {
      const activeColumnId = activeId.replace("column:", "");
      const overColumnId = overId.replace("column:", "");
      if (activeColumnId === overColumnId) return;

      const oldIndex = columns.findIndex((column) => column.id === activeColumnId);
      const newIndex = columns.findIndex((column) => column.id === overColumnId);
      if (oldIndex === -1 || newIndex === -1) return;

      setColumns((prev) => arrayMove(prev, oldIndex, newIndex));
      return;
    }

    if (!activeId.startsWith("card:")) return;

    const activeCardId = activeId.replace("card:", "");
    const activeColumnId = findColumnId(activeCardId, columns);
    if (!activeColumnId) return;

    const overColumnId = overId.startsWith("column:")
      ? overId.replace("column:", "")
      : findColumnId(overId.replace("card:", ""), columns);

    if (!overColumnId) return;

    setColumns((prev) => {
      const next = structuredClone(prev) as ColumnState[];
      const sourceColumn = next.find((column) => column.id === activeColumnId);
      const destinationColumn = next.find(
        (column) => column.id === overColumnId
      );

      if (!sourceColumn || !destinationColumn) return prev;

      const sourceIndex = sourceColumn.cards.findIndex(
        (card) => card.id === activeCardId
      );
      if (sourceIndex === -1) return prev;

      const [movedCard] = sourceColumn.cards.splice(sourceIndex, 1);
      if (!movedCard) return prev;

      let destinationIndex = destinationColumn.cards.length;
      if (overId.startsWith("card:")) {
        const overCardId = overId.replace("card:", "");
        const overIndex = destinationColumn.cards.findIndex(
          (card) => card.id === overCardId
        );
        destinationIndex = overIndex === -1 ? destinationColumn.cards.length : overIndex;
      }

      destinationColumn.cards.splice(destinationIndex, 0, movedCard);

      const newPosition = calculateCardPosition(
        destinationColumn.cards,
        destinationIndex
      );

      movedCard.position = newPosition;
      movedCard.column_id = destinationColumn.id;

      updateCardMutation.mutate({
        cardId: movedCard.id,
        columnId: destinationColumn.id,
        position: newPosition,
      });

      return next;
    });
  };

  if (!sessionReady) {
    return <div className="min-h-screen bg-surface" />;
  }

  if (!hasSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface px-6">
        <main className="w-full max-w-lg">
          <AuthForm />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-outline-variant bg-primary text-on-primary">
        <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-sm font-semibold">
              KF
            </div>
            <div>
              <p className="text-sm font-medium">Kanbanflow</p>
              <p className="text-xs text-white/70">Mission Control</p>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
            <button className="text-white/80 hover:text-white">Roadmap</button>
            <button className="text-white/80 hover:text-white">Teams</button>
            <button className="text-white/80 hover:text-white">Reports</button>
          </nav>
          <div className="flex items-center gap-3">
            <button className="rounded-md border border-white/20 px-3 py-1.5 text-xs font-medium text-white/90">
              Invite
            </button>
            <div className="flex -space-x-2">
              {[
                "#94a3b8",
                "#60a5fa",
                "#34d399",
                "#fbbf24",
              ].map((color, index) => (
                <span
                  key={color}
                  className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-semibold text-white"
                  style={{ backgroundColor: color, zIndex: 10 - index }}
                >
                  {String.fromCharCode(65 + index)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-6 py-6">
        <div className="flex flex-col gap-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold text-on-surface">
              {board?.title ?? "Your Board"}
            </h1>
            <p className="text-sm text-on-surface-variant">
              Single-board view. Drag and drop enabled.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
            <span className="rounded-full bg-surface-container px-3 py-1">
              {dataLoading ? "Loading tasks" : `${columns.length} columns`}
            </span>
            <span className="rounded-full bg-surface-container px-3 py-1">
              {boardLoading ? "Loading" : "Synced"}
            </span>
            <span className="rounded-full bg-surface-container px-3 py-1">
              Updated just now
            </span>
          </div>
        </div>

        <div className="flex gap-6 overflow-x-auto pb-6">
          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={columns.map((column) => `column:${column.id}`)}
              strategy={horizontalListSortingStrategy}
            >
              {columns.map((column) => (
                <SortableColumn key={column.id} column={column} />
              ))}
            </SortableContext>
            <DragOverlay>
              {activeCard ? <CardCard card={activeCard} isOverlay /> : null}
              {activeColumn ? (
                <ColumnColumn column={activeColumn} isOverlay />
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      </section>
    </div>
  );
}

function ColumnColumn({
  column,
  isOverlay = false,
}: {
  column: ColumnState;
  isOverlay?: boolean;
}) {
  const { setNodeRef: setDroppableRef } = useDroppable({
    id: `column:${column.id}`,
  });
  const cardIds = column.cards.map((card) => `card:${card.id}`);
  return (
    <div
      ref={setDroppableRef}
      className={`flex w-[320px] flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-4 ${
        isOverlay ? "shadow-xl" : ""
      }`}
      data-column-id={column.id}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-on-surface-variant">
          {column.title}
        </p>
        <span className="rounded-full bg-surface-container-high px-2 py-1 text-[11px] font-medium text-on-surface-variant">
          {column.cards.length}
        </span>
      </div>

      <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-4">
          {column.cards.map((card) => (
            <SortableCard key={card.id} card={card} />
          ))}
        </div>
      </SortableContext>

      <button className="rounded-md border border-dashed border-outline px-3 py-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high">
        + Add card
      </button>
    </div>
  );
}

function SortableColumn({ column }: { column: ColumnState }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: `column:${column.id}`,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <ColumnColumn column={column} />
    </div>
  );
}

function SortableCard({ card }: { card: Card }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: `card:${card.id}` });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? "opacity-60" : undefined}
      {...attributes}
      {...listeners}
    >
      <CardCard card={card} />
    </div>
  );
}

function CardCard({
  card,
  isOverlay = false,
}: {
  card: Card;
  isOverlay?: boolean;
}) {
  const progress = card.progress_percentage ?? 0;
  const tag = card.tag ?? "General";
  return (
    <div
      className={`flex flex-col gap-4 rounded-md bg-white p-4 shadow-sm ${
        isOverlay ? "rotate-3 shadow-xl" : ""
      }`}
      data-card-id={card.id}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-on-surface">{card.title}</p>
          {card.description ? (
            <p className="text-[13px] leading-[18px] text-on-surface-variant">
              {card.description}
            </p>
          ) : null}
        </div>
        <button className="text-xs text-on-surface-variant">•••</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-secondary/10 px-2 py-1 text-[11px] font-medium text-secondary">
          {tag}
        </span>
        <span className="text-[11px] font-medium text-on-surface-variant">
          {progress}%
        </span>
      </div>

      <div className="h-1 w-full rounded-full bg-surface-container-high">
        <div
          className="h-full rounded-full bg-secondary"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex items-center justify-between">
        <div className="flex -space-x-2">
          {["AL", "BK", "CJ"].map((initials) => (
            <span
              key={initials}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-400 text-[9px] font-semibold text-white"
            >
              {initials}
            </span>
          ))}
        </div>
        <span className="text-[11px] text-on-surface-variant">Due Fri</span>
      </div>
    </div>
  );
}

function findColumnId(cardId: string, columns: ColumnState[]) {
  for (const column of columns) {
    if (column.cards.some((card) => card.id === cardId)) {
      return column.id;
    }
  }
  return null;
}

function calculateCardPosition(cards: Card[], index: number) {
  const prev = cards[index - 1];
  const next = cards[index + 1];
  if (prev && next) {
    return (prev.position + next.position) / 2;
  }
  if (prev && !next) {
    return prev.position + 1024;
  }
  if (!prev && next) {
    return next.position / 2;
  }
  return 1024;
}
