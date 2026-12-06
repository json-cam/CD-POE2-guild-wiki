// Browser-only OCR for character card screenshots. Call from event handlers or onMounted only.
// tesseract.js loads its engine and English data from jsDelivr on first use (~8 MB, then cached).
// Images are read at their original size: upscaling made portrait noise worse in testing.

export async function readCardText(file: Blob, onProgress?: (pct: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.(Math.round(m.progress * 100));
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
