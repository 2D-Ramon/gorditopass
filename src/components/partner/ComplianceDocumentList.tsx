"use client";

import type { DocumentChecklistItem } from "@/lib/partner-documents";

function whenReplaced(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

export function ComplianceDocumentList({
  documents,
  busyLabel,
  onReplace,
}: {
  documents: DocumentChecklistItem[];
  busyLabel?: string | null;
  onReplace?: (label: string, file: File) => void;
}) {
  return (
    <ul className="mt-3 space-y-2">
      {documents.map((doc) => {
        const replaced = whenReplaced(doc.replacedAt);
        const preview =
          Boolean(doc.url) &&
          (doc.mimeType.startsWith("image/") || doc.url.startsWith("data:image"));
        return (
          <li
            key={doc.label}
            className="flex flex-wrap items-start gap-3 rounded-md border border-border px-3 py-2 text-xs"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={doc.url}
                alt=""
                className="h-14 w-14 rounded object-cover"
              />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded bg-elevated text-[10px] font-semibold uppercase text-muted">
                {doc.onFile ? "File" : "None"}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm">{doc.label}</p>
              {doc.onFile ? (
                <p className="text-muted">{doc.fileName || "File on file"}</p>
              ) : (
                <p className="text-amber-200">Missing</p>
              )}
              {replaced && (
                <p className="text-muted">Replaced {replaced}</p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-3">
                {doc.url ? (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand underline"
                  >
                    Open
                  </a>
                ) : null}
                {onReplace && doc.required ? (
                  <label className="cursor-pointer text-brand underline">
                    {busyLabel === doc.label ? "Uploading…" : "Replace"}
                    <input
                      type="file"
                      accept={doc.accept}
                      className="sr-only"
                      disabled={Boolean(busyLabel)}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) onReplace(doc.label, file);
                      }}
                    />
                  </label>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
