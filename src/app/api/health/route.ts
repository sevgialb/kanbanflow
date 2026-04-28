import { supabase } from "@/lib/supabaseClient";

export async function GET() {
  const { error } = await supabase.from("boards").select("id").limit(1);

  if (error) {
    return Response.json(
      { ok: false, error: error.message },
      { status: 500 }
    );
  }

  return Response.json({ ok: true });
}
