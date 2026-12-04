"use client";

/** Shrink a photo in the browser before upload: long side 1600px, JPEG. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A photo for the sheet-music scanner: more detail (long side 2400px), turned if asked, as a JPEG file. */
export async function photoForScan(file: File, rotate = 0): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const turn = ((rotate % 360) + 360) % 360;
    const canvas = document.createElement("canvas");
    canvas.width = turn === 90 || turn === 270 ? h : w;
    canvas.height = turn === 90 || turn === 270 ? w : h;
    const g = canvas.getContext("2d")!;
    g.translate(canvas.width / 2, canvas.height / 2);
    g.rotate((turn * Math.PI) / 180);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    return await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("image"))), "image/jpeg", 0.9));
  } finally {
    URL.revokeObjectURL(url);
  }
}
