const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const seedEmail = process.env.SEED_EMAIL;
const seedPassword = process.env.SEED_PASSWORD;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables.");
}

if (!seedEmail || !seedPassword) {
  throw new Error("Missing SEED_EMAIL or SEED_PASSWORD.");
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function main() {
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: seedEmail,
    password: seedPassword,
  });

  if (signInError) {
    throw new Error(`Sign-in failed: ${signInError.message}`);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("No authenticated user found after sign-in.");
  }

  console.log(`Signed in as user: ${user.id}`);

  const { data: board, error: boardError } = await supabase
    .from("boards")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (boardError) {
    throw new Error(boardError.message);
  }

  if (!board) {
    throw new Error("Board not found. Open the app once to create a board.");
  }

  console.log(`Using board: ${board.id}`);

  const { data: existingColumns } = await supabase
    .from("columns")
    .select("id")
    .eq("board_id", board.id)
    .limit(1);

  if (existingColumns && existingColumns.length > 0) {
    console.log("Seed skipped: columns already exist.");
    return;
  }

  const columns = [
    { title: "Backlog", position: 1024 },
    { title: "In Progress", position: 2048 },
    { title: "Review", position: 3072 },
    { title: "Done", position: 4096 },
  ];

  const { data: insertedColumns, error: columnsError } = await supabase
    .from("columns")
    .insert(
      columns.map((column) => ({
        ...column,
        board_id: board.id,
      }))
    )
    .select("id, title");

  if (columnsError || !insertedColumns) {
    throw new Error(columnsError?.message || "Failed to create columns.");
  }

  console.log(`Inserted columns: ${insertedColumns.length}`);

  const columnLookup = Object.fromEntries(
    insertedColumns.map((column) => [column.title, column.id])
  );

  const cards = [
    {
      title: "Scope customer interviews",
      description: "Clarify launch readiness gaps and outreach list.",
      tag: "Research",
      progress_percentage: 20,
      columnTitle: "Backlog",
      position: 1024,
    },
    {
      title: "Wireframe analytics view",
      description: "Draft insights layout for executive view.",
      tag: "Design",
      progress_percentage: 35,
      columnTitle: "Backlog",
      position: 2048,
    },
    {
      title: "Ship onboarding flow",
      description: "Add email verification and team invite step.",
      tag: "Feature",
      progress_percentage: 60,
      columnTitle: "In Progress",
      position: 1024,
    },
    {
      title: "Refactor query caching",
      description: "Align TanStack query keys with board scope.",
      tag: "Engineering",
      progress_percentage: 45,
      columnTitle: "In Progress",
      position: 2048,
    },
    {
      title: "Finalize pricing update",
      description: "Confirm tier names and contract language.",
      tag: "Revenue",
      progress_percentage: 80,
      columnTitle: "Review",
      position: 1024,
    },
    {
      title: "Security audit checklist",
      description: "Collect artifacts for SOC2 evidence.",
      tag: "Compliance",
      progress_percentage: 55,
      columnTitle: "Review",
      position: 2048,
    },
    {
      title: "Launch readiness review",
      description: "Cross-team go/no-go validation done.",
      tag: "Program",
      progress_percentage: 100,
      columnTitle: "Done",
      position: 1024,
    },
    {
      title: "Marketing kit delivery",
      description: "Finalize decks, briefs, and press assets.",
      tag: "Marketing",
      progress_percentage: 100,
      columnTitle: "Done",
      position: 2048,
    },
  ];

  const { error: cardsError } = await supabase.from("cards").insert(
    cards.map((card) => ({
      title: card.title,
      description: card.description,
      tag: card.tag,
      progress_percentage: card.progress_percentage,
      column_id: columnLookup[card.columnTitle],
      position: card.position,
    }))
  );

  if (cardsError) {
    throw new Error(cardsError.message);
  }

  const { data: columnCheck, error: columnCheckError } = await supabase
    .from("columns")
    .select("id", { count: "exact" })
    .eq("board_id", board.id);

  if (columnCheckError) {
    throw new Error(`Column check failed: ${columnCheckError.message}`);
  }

  const { data: cardCheck, error: cardCheckError } = await supabase
    .from("cards")
    .select("id", { count: "exact" })
    .in("column_id", insertedColumns.map((column) => column.id));

  if (cardCheckError) {
    throw new Error(`Card check failed: ${cardCheckError.message}`);
  }

  console.log(`Column count for board: ${columnCheck?.length ?? 0}`);
  console.log(`Card count for inserted columns: ${cardCheck?.length ?? 0}`);
  console.log("Seed completed.");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
