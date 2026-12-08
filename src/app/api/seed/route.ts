import { privateJson, requireTeamViewer } from "@/lib/auth";
import { resetAllData, seedSampleData } from "@/lib/seed";

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json().catch(() => ({}))) as {
    action?: "seed" | "reset";
  };
  if (body.action === "reset") {
    await resetAllData();
    return privateJson({ ok: true, action: "reset" });
  }
  await seedSampleData();
  return privateJson({ ok: true, action: "seed" });
}
