export type Board = {
  id: string;
  title: string;
  user_id: string;
  created_at: string;
  updated_at: string;
};

export type Column = {
  id: string;
  title: string;
  position: number;
  board_id: string;
  created_at: string;
  updated_at: string;
};

export type Card = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  column_id: string;
  progress_percentage: number | null;
  tag: string | null;
  created_at: string;
  updated_at: string;
};
