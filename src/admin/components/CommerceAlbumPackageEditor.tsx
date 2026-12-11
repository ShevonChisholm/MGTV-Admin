import { useRef, useState } from "react";
import { api } from "../api/client";

type Props = {
  product: {
    id: string;
    version: number;
    status: string;
    albumPackage?: { filename: string };
  };
  canEdit: boolean;
  onSaved: () => Promise<void>;
};

export default function CommerceAlbumPackageEditor({ product, canEdit, onSaved }: Props) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const operationKey = useRef("");

  async function save() {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      operationKey.current ||= crypto.randomUUID();
      await api(
        "/admin/commerce/products/" + product.id + "/album-package?filename=" + encodeURIComponent(file.name),
        "POST", file, product.version, operationKey.current,
      );
      await onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The album ZIP could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Private album delivery" className="space-y-3 rounded-xl border p-4">
      <h3 className="text-lg font-semibold">Private album ZIP</h3>
      {product.albumPackage && (
        <p className="break-all" role="status">{product.albumPackage.filename} · Ready for paid orders</p>
      )}
      {canEdit && product.status !== "published" && (
        <>
          <label className="block">
            <span className="block text-sm text-muted">Album ZIP with MP3 tracks, artwork and credits</span>
            <input
              className="mt-2 block w-full min-w-0 text-sm"
              type="file"
              accept=".zip,application/zip"
              disabled={busy}
              onChange={(event) => {
                setFile(event.currentTarget.files?.[0]);
                setError("");
                operationKey.current = "";
              }}
            />
          </label>
          <button className="btn btn-secondary" type="button" disabled={!file || busy} onClick={() => void save()}>
            {busy ? "Uploading ZIP…" : product.albumPackage ? "Replace ZIP for future orders" : "Attach album ZIP"}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-red-400">{error}</p>}
    </section>
  );
}
