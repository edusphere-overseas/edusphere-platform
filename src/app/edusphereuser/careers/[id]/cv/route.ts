import { NextResponse } from "next/server";
import { signedDownload } from "@/lib/cms/media";
import { createClient } from "@/lib/supabase/server";

/** A job applicant's CV: admins only, through a 5-minute link */
export async function GET(_: Request, { params }: RouteContext<"/edusphereuser/careers/[id]/cv">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  // The database only returns applications to admins
  const { data: a } = await supabase.from("job_applications").select("cv_key, cv_name, cv_mime").eq("id", id).maybeSingle();
  if (!a) return new NextResponse("Not found", { status: 404 });
  const url = await signedDownload(a.cv_key, a.cv_name, a.cv_mime);
  return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
}
