"use client";

import { useEffect, useState } from "react";
import { ComplianceDocumentList } from "@/components/partner/ComplianceDocumentList";
import { authedFetch } from "@/lib/authed";
import type { DocumentChecklistItem } from "@/lib/partner-documents";

type DocumentsResponse = {
  applicationId?: string | null;
  submittedAt?: string | null;
  status?: string | null;
  businessName?: string | null;
  documents?: DocumentChecklistItem[];
  error?: string;
};

export function PartnerDocuments() {
  const [documents, setDocuments] = useState<DocumentChecklistItem[]>([]);
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  function applyPayload(data: DocumentsResponse) {
    setApplicationId(data.applicationId ?? null);
    setSubmittedAt(data.submittedAt ?? null);
    setStatus(data.status ?? null);
    setDocuments(Array.isArray(data.documents) ? data.documents : []);
  }

  useEffect(() => {
    let cancel = false;
    void authedFetch("/api/partner/documents")
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as DocumentsResponse;
        if (cancel) return;
        if (!res.ok) {
          setError(data.error ?? "Could not load documents.");
          return;
        }
        applyPayload(data);
      })
      .catch(() => {
        if (!cancel) setError("Could not load documents.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function replace(label: string, file: File) {
    setBusyLabel(label);
    setError("");
    setNotice("");
    try {
      const kind = file.type === "image/gif" ? "gif" : "apply";
      const { uploadFiles } = await import("@/lib/upload-client");
      const [uploaded] = await uploadFiles([file], kind);
      if (!uploaded?.url || uploaded.stored !== "r2") {
        throw new Error(
          "Document storage did not keep that file. Try the upload again.",
        );
      }
      const res = await authedFetch("/api/partner/documents", {
        method: "POST",
        body: JSON.stringify({
          label,
          fileName: uploaded.fileName || file.name,
          mimeType: uploaded.contentType || file.type,
          sizeBytes: uploaded.bytes ?? file.size,
          url: uploaded.url,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as DocumentsResponse;
      if (!res.ok) throw new Error(data.error ?? "Could not replace that file.");
      applyPayload(data);
      setNotice(`${label} replaced.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not replace that file.");
    } finally {
      setBusyLabel(null);
    }
  }

  const submitted = submittedAt ? new Date(submittedAt) : null;
  const submittedLabel =
    submitted && !Number.isNaN(submitted.getTime())
      ? submitted.toLocaleString()
      : "";

  return (
    <section className="mt-6 gp-card gp-card-static p-5">
      <h2 className="font-semibold">Compliance documents</h2>
      <p className="mt-1 text-sm text-muted">
        These are the files from your intake. Open one, or replace it when it
        expires or the details change. Owner and manager only.
      </p>
      {submittedLabel && (
        <p className="mt-2 text-xs text-muted">
          Intake {status ? `${status} · ` : ""}
          submitted {submittedLabel}
        </p>
      )}
      {loading && <p className="mt-4 text-sm text-muted">Loading documents…</p>}
      {error && (
        <p className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="mt-4 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          {notice}
        </p>
      )}
      {!loading && !applicationId && !error && (
        <p className="mt-4 text-sm text-muted">
          No intake application is linked to this restaurant yet.
        </p>
      )}
      {!loading && applicationId && documents.length > 0 && (
        <ComplianceDocumentList
          documents={documents}
          busyLabel={busyLabel}
          onReplace={(label, file) => void replace(label, file)}
        />
      )}
    </section>
  );
}
