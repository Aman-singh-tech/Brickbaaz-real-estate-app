"use client";

import { useState } from "react";

export default function DownloadPropertyPhotos({ propertyId, title, hasPhotos }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/owner/properties/${propertyId}/photos`);
      if (!response.ok) {
        const body = await response.json();
        throw Error(body.error || "Download failed. Please try again.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `Brickbaaz-Property-${propertyId}-Photos.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Give mobile browsers time to hand the file to their download manager.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (reason) {
      setError(reason.message || "Download failed. Please try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={pending || !hasPhotos} onClick={download}
        aria-label={`Download JPG photos of ${title}`} aria-busy={pending}
        title={hasPhotos ? "Download all photos as JPG (ZIP)" : "No photos to download"}
        className="flex min-h-10 items-center gap-2 rounded-xl bg-fill px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></svg>
        {pending ? "Preparing photos…" : "Photos ZIP"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
