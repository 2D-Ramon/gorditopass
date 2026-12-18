/** Required intake files. Labels match the apply form exactly. */

export const PARTNER_DOC_ACCEPT = "image/*,.pdf,.doc,.docx";

export const PARTNER_DOCUMENTS = [
  { label: "Logo", accept: "image/*" },
  { label: "Menu", accept: PARTNER_DOC_ACCEPT },
  {
    label: "Health department license (tied to the kitchen address)",
    accept: PARTNER_DOC_ACCEPT,
  },
  { label: "EIN", accept: PARTNER_DOC_ACCEPT },
  { label: "State sales tax permit", accept: PARTNER_DOC_ACCEPT },
  {
    label: "Owner/manager food handler certification",
    accept: PARTNER_DOC_ACCEPT,
  },
  { label: "Owner state issued ID/passport", accept: PARTNER_DOC_ACCEPT },
  { label: "Legal business name documentation", accept: PARTNER_DOC_ACCEPT },
] as const;

export type PartnerDocumentLabel = (typeof PARTNER_DOCUMENTS)[number]["label"];

export type DocumentChecklistItem = {
  label: string;
  accept: string;
  required: boolean;
  fileName: string;
  mimeType: string;
  sizeBytes: number | null;
  url: string;
  replacedAt: string;
  onFile: boolean;
};

/** Owner and manager only. Marketing and employees do not see IDs or tax files. */
export function canViewComplianceDocs(
  staffRole: string | null | undefined,
): boolean {
  const role = staffRole || "owner";
  return role === "owner" || role === "manager";
}

export function isPartnerDocumentLabel(label: string): boolean {
  return PARTNER_DOCUMENTS.some((item) => item.label === label);
}

/** Drop javascript: and other non-file links before rendering an Open button. */
export function safeDocumentHref(url: string): string {
  const value = url.trim();
  if (!value) return "";
  if (
    value.startsWith("data:image/") ||
    value.startsWith("data:application/pdf") ||
    value.startsWith("data:application/msword") ||
    value.startsWith(
      "data:application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
  ) {
    return value.length <= 1_500_000 ? value : "";
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return value;
  } catch {
    return "";
  }
  return "";
}

type StoredUpload = {
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number | null;
  url: string;
  replacedAt: string;
};

function readUploads(raw: unknown): StoredUpload[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredUpload[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const label = String(row.label ?? "").trim();
    const fileName = String(row.fileName ?? "").trim();
    const url = String(row.dataUrl ?? row.url ?? "").trim();
    if (!label && !fileName && !url) continue;
    const size = Number(row.sizeBytes);
    out.push({
      label,
      fileName: fileName || "file",
      mimeType: String(row.mimeType ?? ""),
      sizeBytes: Number.isFinite(size) && size >= 0 ? size : null,
      url,
      replacedAt: String(row.replacedAt ?? ""),
    });
  }
  return out;
}

/** Required slots in intake order, then any extra files kept on the application. */
export function documentChecklist(raw: unknown): DocumentChecklistItem[] {
  const stored = readUploads(raw);
  const used = new Set<number>();
  const items: DocumentChecklistItem[] = PARTNER_DOCUMENTS.map((spec) => {
    let matchIndex = -1;
    for (let i = stored.length - 1; i >= 0; i--) {
      if (stored[i].label === spec.label) {
        matchIndex = i;
        break;
      }
    }
    if (matchIndex >= 0) used.add(matchIndex);
    const hit = matchIndex >= 0 ? stored[matchIndex] : null;
    const url = hit ? safeDocumentHref(hit.url) : "";
    return {
      label: spec.label,
      accept: spec.accept,
      required: true,
      fileName: hit?.fileName ?? "",
      mimeType: hit?.mimeType ?? "",
      sizeBytes: hit?.sizeBytes ?? null,
      url,
      replacedAt: hit?.replacedAt ?? "",
      onFile: Boolean(hit && (hit.fileName || url)),
    };
  });
  stored.forEach((hit, index) => {
    if (used.has(index)) return;
    items.push({
      label: hit.label || "Other file",
      accept: PARTNER_DOC_ACCEPT,
      required: false,
      fileName: hit.fileName,
      mimeType: hit.mimeType,
      sizeBytes: hit.sizeBytes,
      url: safeDocumentHref(hit.url),
      replacedAt: hit.replacedAt,
      onFile: Boolean(hit.fileName || hit.url),
    });
  });
  return items;
}
