export type DownloadFormat = "pdf" | "docx";

export async function downloadDocument(docId: string, format: DownloadFormat, title?: string): Promise<{ ok: boolean; filename?: string; error?: string }> {
  try {
    // Fetch metadata to get stored spec
    let meta: any = null;
    try {
      const mres = await fetch(`/api/documents/${docId}`);
      if (mres.ok) meta = await mres.json();
    } catch {}
    let targetId = docId;
    let targetFormat = format;
    // If requesting a different format than original, render it first
    const originalFormat = meta?.format || "pdf";
    if (format !== originalFormat) {
      const spec = meta?.spec;
      if (!spec) {
        return { ok: false, error: "File no longer available" };
      }
      const renderSpec = { ...spec, format };
      const r = await fetch("/api/documents/render", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(renderSpec) });
      if (!r.ok) return { ok: false, error: "Render failed" };
      const data = await r.json();
      targetId = data.id;
    }
    const url = `/api/documents/${targetId}/download?format=${targetFormat}`;
    const res = await fetch(url);
    if (!res.ok) return { ok: false, error: "Download failed" };
    const blob = await res.blob();
    const filename = `${(title || meta?.title || "document").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 100) || "document"}.${targetFormat}`;
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 10000);
    return { ok: true, filename };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}