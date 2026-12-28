/**
 * Tope del logo guardado (data URI). Igual que el check profiles_logo_format de
 * la base (migración 20261228000018).
 */
export const MAX_LOGO_CHARS = 200_000;

/** Tamaño máximo del archivo que se acepta para procesar. */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

// El logo sale a unos 45 × 16 mm en el PDF: con esto queda nítido al imprimir.
const MAX_WIDTH = 600;
const MAX_HEIGHT = 240;

export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp";

/**
 * Achica la imagen en el browser y la devuelve como data URI. Sale en PNG para
 * conservar la transparencia; si así pasa el tope (una foto, por ejemplo), en
 * JPEG sobre blanco. Tira un Error con el mensaje para mostrar.
 */
export async function fileToLogo(file: File): Promise<string> {
  if (!LOGO_ACCEPT.split(",").includes(file.type)) {
    throw new Error("El logo tiene que ser PNG, JPG o WebP.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("El archivo pesa más de 10 MB. Probá con uno más chico.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("No pudimos leer la imagen. Probá con otro archivo.");
  }

  const scale = Math.min(1, MAX_WIDTH / bitmap.width, MAX_HEIGHT / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Tu navegador no pudo procesar la imagen.");
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const png = canvas.toDataURL("image/png");
  if (png.length <= MAX_LOGO_CHARS) return png;

  // JPEG no tiene transparencia: sin fondo, lo transparente saldría negro.
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const jpeg = canvas.toDataURL("image/jpeg", 0.88);
  if (jpeg.length <= MAX_LOGO_CHARS) return jpeg;
  throw new Error("La imagen quedó muy pesada. Probá con una más simple.");
}
