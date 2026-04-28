import { supabase } from "@/lib/supabaseClient";
import type { Board, Card, Column } from "@/lib/types";

export type ColumnWithCards = Column & { cards: Card[] };

export type BoardData = {
  board: Board;
  columns: ColumnWithCards[];
};

export async function getBoardData(): Promise<BoardData | null> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: board, error: boardError } = await supabase
    .from("boards")
    .select("id, title, user_id, created_at, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (boardError) {
    throw new Error(boardError.message);
  }

  if (!board) {
    return null;
  }

  const { data: columns, error: columnsError } = await supabase
    .from("columns")
    .select("id, title, position, board_id, created_at, updated_at")
    .eq("board_id", board.id)
    .order("position", { ascending: true });

  if (columnsError) {
    throw new Error(columnsError.message);
  }

  const columnIds = (columns ?? []).map((column) => column.id);
  let cards: { column_id: string }[] | null = [];

  if (columnIds.length > 0) {
    const { data: cardsData, error: cardsError } = await supabase
      .from("cards")
      .select(
        "id, title, description, position, column_id, progress_percentage, tag, created_at, updated_at"
      )
      .in("column_id", columnIds)
      .order("position", { ascending: true });

    if (cardsError) {
      throw new Error(cardsError.message);
    }

    cards = cardsData as { column_id: string }[];
  }

  const cardMap = new Map<string, Card[]>();
  (cards ?? []).forEach((card) => {
    const list = cardMap.get(card.column_id) ?? [];
    list.push(card as Card);
    cardMap.set(card.column_id, list);
  });

  const columnData = (columns ?? []).map((column) => ({
    ...(column as Column),
    cards: cardMap.get(column.id) ?? [],
  }));

  return {
    board: board as Board,
    columns: columnData,
  };
}

export async function getOrCreateBoard() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: existingBoard, error: existingError } = await supabase
    .from("boards")
    .select("id, title, user_id, created_at, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existingBoard) {
    return existingBoard as Board;
  }

  const { data: createdBoard, error: createError } = await supabase
    .from("boards")
    .insert({ title: "My Board", user_id: user.id })
    .select("id, title, user_id, created_at, updated_at")
    .single();

  if (createError) {
    throw new Error(createError.message);
  }

  return createdBoard as Board;
}

export async function updateCardPosition(params: {
  cardId: string;
  columnId: string;
  position: number;
}) {
  const { cardId, columnId, position } = params;
  const { error } = await supabase
    .from("cards")
    .update({ column_id: columnId, position })
    .eq("id", cardId);

  if (error) {
    throw new Error(error.message);
  }
}
