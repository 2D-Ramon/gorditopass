import { NextResponse } from "next/server";
import { requirePartner } from "@/app/api/partner/_guard";
import {
  canViewComplianceDocs,
  documentChecklist,
  isPartnerDocumentLabel,
} from "@/lib/partner-documents";
import { createOpsClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type AppRow = {
  id: string;
  payload: unknown;
  created_at: string | null;
  status: string | null;
  email: string | null;
  listing_id: string | null;
  name: string | null;
};

const APP_COLUMNS =
  "id, payload, created_at, status, email, listing_id, name";

function literalIlike(value: string) {
  return value.replace(/[%_\\]/g, (ch) => `\\${ch}`);
}

function newest(rows: AppRow[]): AppRow | null {
  if (!rows.length) return null;
  return [...rows].sort((a, b) =>
    String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")),
  )[0];
}

/**
 * The partner dashboard exists only after approval, which writes listing_id.
 * Email is the fallback for an older approval that never stored listing_id.
 * Name-only matching is intentionally omitted so one business cannot open
 * another business's tax or ID files.
 */
async function loadPartnerApplication(
  restaurantId: string,
  profileEmail: string,
): Promise<{ row: AppRow | null; error: string | null }> {
  const sb = createOpsClient();
  const { data: listing } = await sb
    .from("listings")
    .select("id, owner_email")
    .eq("id", restaurantId)
    .maybeSingle();

  const linked = await sb
    .from("partner_applications")
    .select(APP_COLUMNS)
    .eq("listing_id", restaurantId);
  if (linked.error) return { row: null, error: linked.error.message };
  const linkedRows = (linked.data ?? []) as AppRow[];
  if (linkedRows.length) return { row: newest(linkedRows), error: null };

  const emails = new Set<string>();
  const owner = String(listing?.owner_email ?? "").trim().toLowerCase();
  const mine = profileEmail.trim().toLowerCase();
  if (owner) emails.add(owner);
  if (mine) emails.add(mine);

  const found: AppRow[] = [];
  for (const email of emails) {
    const res = await sb
      .from("partner_applications")
      .select(APP_COLUMNS)
      .ilike("email", literalIlike(email));
    if (res.error) return { row: null, error: res.error.message };
    for (const row of (res.data ?? []) as AppRow[]) {
      const rowEmail = String(row.email ?? "").trim().toLowerCase();
      const linkedId = String(row.listing_id ?? "");
      if (rowEmail !== email) continue;
      if (linkedId && linkedId !== restaurantId) continue;
      found.push(row);
    }
  }
  return { row: newest(found), error: null };
}

function payloadObject(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? { ...(raw as Record<string, unknown>) }
    : {};
}

function jsonFor(row: AppRow | null) {
  const payload = payloadObject(row?.payload);
  return {
    applicationId: row?.id ?? null,
    submittedAt: row?.created_at ?? null,
    status: row?.status ?? null,
    businessName: row?.name ?? null,
    documents: documentChecklist(payload.uploads),
  };
}

function complianceDenied(staffRole: string | null | undefined) {
  if (canViewComplianceDocs(staffRole)) return null;
  return NextResponse.json(
    { error: "Owner or manager only." },
    { status: 403 },
  );
}

/** Replacement files must be objects this app just stored under apply/ or gif/. */
function isAllowedStoredDocumentUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    return false;
  }
  const baseRaw = String(process.env.R2_PUBLIC_BASE_URL ?? "").trim();
  if (!baseRaw) return false;
  let base: URL;
  try {
    base = new URL(baseRaw);
  } catch {
    return false;
  }
  if (parsed.origin !== base.origin) return false;
  const prefix = base.pathname.replace(/\/+$/, "");
  const path = parsed.pathname;
  const rest = prefix
    ? path.startsWith(`${prefix}/`)
      ? path.slice(prefix.length)
      : ""
    : path;
  return rest.startsWith("/apply/") || rest.startsWith("/gif/");
}

function allowedMime(label: string, mime: string): boolean {
  if (!mime) return true;
  if (label === "Logo") return mime.startsWith("image/");
  return (
    mime.startsWith("image/") ||
    mime === "application/pdf" ||
    mime === "application/msword" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

export async function GET(req: Request) {
  const { profile, error: guardError } = await requirePartner(req);
  if (!profile) return guardError!;
  const denied = complianceDenied(profile.staff_role);
  if (denied) return denied;

  const loaded = await loadPartnerApplication(
    profile.restaurant_id!,
    profile.email ?? "",
  );
  if (loaded.error) {
    return NextResponse.json({ error: loaded.error }, { status: 500 });
  }
  return NextResponse.json(jsonFor(loaded.row));
}

export async function POST(req: Request) {
  const { profile, error: guardError } = await requirePartner(req);
  if (!profile) return guardError!;
  const denied = complianceDenied(profile.staff_role);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    label?: string;
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    url?: string;
  } | null;
  const label = String(body?.label ?? "").trim();
  const url = String(body?.url ?? "").trim();
  const mimeType = String(body?.mimeType ?? "").trim().toLowerCase();
  const fileName = String(body?.fileName ?? "file")
    .replace(/[\r\n\t]/g, " ")
    .trim()
    .slice(0, 180);
  const sizeBytes = Number(body?.sizeBytes);

  if (!isPartnerDocumentLabel(label)) {
    return NextResponse.json({ error: "Unknown document." }, { status: 400 });
  }
  if (!isAllowedStoredDocumentUrl(url)) {
    return NextResponse.json(
      { error: "Upload the file through Gordito before replacing it." },
      { status: 400 },
    );
  }
  if (!allowedMime(label, mimeType)) {
    return NextResponse.json(
      { error: "That file type is not accepted for this document." },
      { status: 400 },
    );
  }

  const loaded = await loadPartnerApplication(
    profile.restaurant_id!,
    profile.email ?? "",
  );
  if (loaded.error) {
    return NextResponse.json({ error: loaded.error }, { status: 500 });
  }
  if (!loaded.row) {
    return NextResponse.json(
      { error: "No intake application is on file for this restaurant." },
      { status: 404 },
    );
  }

  const payload = payloadObject(loaded.row.payload);
  const uploads = Array.isArray(payload.uploads) ? [...payload.uploads] : [];
  const without = uploads.filter((item) => {
    if (!item || typeof item !== "object") return true;
    return String((item as { label?: string }).label ?? "") !== label;
  });
  without.push({
    label,
    fileName: fileName || "file",
    mimeType,
    sizeBytes: Number.isFinite(sizeBytes) && sizeBytes >= 0 ? sizeBytes : null,
    dataUrl: url,
    replacedAt: new Date().toISOString(),
  });
  payload.uploads = without;

  const sb = createOpsClient();
  const { error } = await sb
    .from("partner_applications")
    .update({ payload })
    .eq("id", loaded.row.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    ok: true,
    ...jsonFor({ ...loaded.row, payload }),
  });
}
