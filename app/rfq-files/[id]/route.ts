import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notFound = () => new NextResponse("Not found", { status: 404 });

// One file on a buyer request. The database decides who may see it (rfq_attachment_path answers as the caller,
// signed in or not); only then does the server sign a 5-minute link to the private bucket.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("rfq_attachment_path", { p_id: id });
  if (error) console.error("rfq_attachment_path failed", error.message);
  if (!path) return notFound();
  const signed = await createAdminClient().storage.from("rfq-files").createSignedUrl(path, 300, { download: false });
  if (signed.error) {
    console.error("rfq-files signing failed", signed.error.message);
    return notFound();
  }
  const res = NextResponse.redirect(signed.data.signedUrl, 302);
  res.headers.set("Cache-Control", "private, max-age=60");
  return res;
}
