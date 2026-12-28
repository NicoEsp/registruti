import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { Invoice, TimeEntry } from "@/lib/types";
import { SITE_NAME } from "@/lib/site";
import { parseISODate } from "@/lib/format";
import { hasIssuerData, type InvoiceIssuer } from "@/lib/invoiceIssuer";

// jspdf-autotable adjunta `lastAutoTable` a la instancia de jsPDF pero no la
// declara en sus tipos; la exponemos de forma tipada para evitar casts frágiles.
declare module "jspdf" {
  interface jsPDF {
    lastAutoTable: { finalY: number };
  }
}

type EntryRow = Pick<TimeEntry, "entry_date" | "duration_minutes" | "description">;

// El tipo vive en invoiceIssuer.ts (sin jspdf) para que InvoiceDocument y el
// link público lo usen sin arrastrar la librería; acá se re-exporta porque
// las páginas lo importan de este módulo.
export type { InvoiceIssuer };

export interface InvoicePdfData {
  invoice: Omit<Invoice, "user_id"> | Invoice;
  clientName: string;
  clientContact?: string | null;
  clientEmail?: string | null;
  entries: EntryRow[];
  issuer?: InvoiceIssuer | null;
}

// Paleta inspirada en la factura de referencia: azul oscuro para títulos/total,
// gris para labels y líneas suaves.
const NAVY: [number, number, number] = [43, 42, 77];
const INK: [number, number, number] = [51, 55, 69];
const MUTED: [number, number, number] = [128, 133, 148];
const LINE: [number, number, number] = [228, 230, 236];

/** DD-MM-YYYY, como el invoice de referencia. */
function formatDashDate(iso: string): string {
  const d = parseISODate(iso);
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
}

/** Horas en decimal: 1, 1.5, 0.75 (sin ceros de más). */
function formatQty(minutes: number): string {
  const hours = minutes / 60;
  return hours % 1 === 0 ? hours.toString() : hours.toFixed(2).replace(/0$/, "");
}

/** Monto numérico sin símbolo (ej. 1.234,56). */
function formatAmount(amount: number): string {
  return new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const LOGO_MAX_WIDTH = 45;
const LOGO_MAX_HEIGHT = 18;

/** Dibuja el logo alineado a la derecha. Si no se puede leer, el PDF sale sin él. */
function drawLogo(doc: jsPDF, logo: string, rightX: number, top: number): void {
  try {
    const { width, height, fileType } = doc.getImageProperties(logo);
    const scale = Math.min(LOGO_MAX_WIDTH / width, LOGO_MAX_HEIGHT / height);
    const w = width * scale;
    doc.addImage(logo, fileType, rightX - w, top, w, height * scale, undefined, "FAST");
  } catch {
    /* un logo dañado no tiene que impedir cobrar */
  }
}

/**
 * Construye el PDF del invoice replicando el layout de la factura de referencia:
 * título "Invoice", metadatos, "Facturado a", tabla DESCRIPCIÓN/CANTIDAD/IMPORTE
 * con el detalle de lo trabajado, y SUBTOTAL + TOTAL.
 */
export function buildInvoicePdf({
  invoice,
  clientName,
  clientContact,
  clientEmail,
  entries,
  issuer,
}: InvoicePdfData): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  const rightX = pageWidth - marginX;
  let y = 24;

  // Arriba a la derecha: el logo del emisor o, en el plan gratis, la marca.
  doc.setFont("helvetica", "bold");
  if (issuer?.logo) {
    drawLogo(doc, issuer.logo, rightX, 14);
  } else if (!issuer?.unbranded) {
    doc.setFontSize(10);
    doc.setTextColor(...MUTED);
    doc.text(SITE_NAME, rightX, y - 6, { align: "right" });
  }

  doc.setFontSize(30);
  doc.setTextColor(...NAVY);
  doc.text("Invoice", marginX, y + 4);
  y += 16;

  // Metadatos (labels en negrita + valores)
  const meta: [string, string][] = [
    ["N° de invoice:", invoice.invoice_number],
    ["Fecha de emisión:", formatDashDate(invoice.issue_date)],
  ];
  if (invoice.due_date) meta.push(["Vencimiento:", formatDashDate(invoice.due_date)]);
  meta.push([
    "Período:",
    `${formatDashDate(invoice.period_start)} – ${formatDashDate(invoice.period_end)}`,
  ]);

  doc.setFontSize(9.5);
  const valueX = marginX + 34;
  for (const [label, value] of meta) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...NAVY);
    doc.text(label, marginX, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...INK);
    doc.text(value, valueX, y);
    y += 6;
  }

  y += 8;
  const startY = y;
  const rightColX = marginX + 95;

  // Columna izquierda: Facturado a (cliente)
  let leftY = startY;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text("Facturado a:", marginX, leftY);
  leftY += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.text(clientName, marginX, leftY);
  leftY += 5;
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  if (clientContact) {
    doc.text(clientContact, marginX, leftY);
    leftY += 5;
  }
  if (clientEmail) {
    doc.text(clientEmail, marginX, leftY);
    leftY += 5;
  }

  // Columna derecha: De (emisor), si hay datos cargados
  let rightY = startY;
  if (hasIssuerData(issuer)) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...NAVY);
    doc.text("De:", rightColX, rightY);
    rightY += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    if (issuer.businessName) {
      doc.text(issuer.businessName, rightColX, rightY);
      rightY += 5;
    }
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    if (issuer.taxId) {
      doc.text(`CUIT/ID: ${issuer.taxId}`, rightColX, rightY);
      rightY += 5;
    }
    if (issuer.email) {
      doc.text(issuer.email, rightColX, rightY);
      rightY += 5;
    }
    if (issuer.address) {
      const addrLines = doc.splitTextToSize(issuer.address, rightX - rightColX);
      doc.text(addrLines, rightColX, rightY);
      rightY += addrLines.length * 5;
    }
  }

  y = Math.max(leftY, rightY) + 6;

  // Tabla: DESCRIPCIÓN · CANTIDAD · IMPORTE
  autoTable(doc, {
    startY: y,
    theme: "plain",
    head: [["DESCRIPCIÓN", "FECHA", "HORAS", "IMPORTE"]],
    body: entries.map((e) => [
      e.description || "Trabajo de consultoría",
      formatDashDate(e.entry_date),
      formatQty(e.duration_minutes),
      formatAmount((e.duration_minutes / 60) * invoice.hourly_rate),
    ]),
    margin: { left: marginX, right: marginX },
    styles: {
      fontSize: 9.5,
      cellPadding: { top: 4.5, bottom: 4.5, left: 0, right: 0 },
      textColor: INK,
      lineColor: LINE,
      lineWidth: { bottom: 0.1 },
    },
    headStyles: {
      fontStyle: "bold",
      fontSize: 8.5,
      textColor: MUTED,
      lineColor: LINE,
      lineWidth: { bottom: 0.3 },
      cellPadding: { top: 2, bottom: 4, left: 0, right: 0 },
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 26 },
      2: { halign: "right", cellWidth: 20 },
      3: { halign: "right", cellWidth: 30 },
    },
    // Aire a la derecha de la descripción para que no toque la columna Fecha.
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 0) {
        data.cell.styles.cellPadding = { top: 4.5, bottom: 4.5, left: 0, right: 6 };
      }
    },
  });

  const afterTable = doc.lastAutoTable.finalY;
  const code = invoice.currency;
  const pageHeight = doc.internal.pageSize.getHeight();

  // Si el bloque de totales/notas/datos de pago no entra en lo que queda de
  // página (facturas con muchas entradas), lo pasamos a una hoja nueva para
  // que no se dibuje fuera del área imprimible.
  // El corte de línea se mide con la fuente activa: la misma con que se dibuja.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const noteLines: string[] = invoice.notes ? doc.splitTextToSize(invoice.notes, rightX - marginX) : [];
  const paymentDetails = issuer?.paymentDetails?.trim() ?? "";
  const paymentLines: string[] = paymentDetails ? doc.splitTextToSize(paymentDetails, rightX - marginX) : [];
  const totalsBlockHeight =
    25 +
    (invoice.notes ? 14 + noteLines.length * 4 : 0) +
    (paymentLines.length ? 14 + 5 + paymentLines.length * 4 : 0);
  let ty = afterTable + 9;
  if (ty + totalsBlockHeight > pageHeight - 20) {
    doc.addPage();
    ty = 24;
  }

  // Notas y datos de pago son texto libre: con muchos renglones pueden ocupar
  // más de una hoja. Se cortan antes del pie.
  const textBottom = pageHeight - 24;
  const ensureRoom = (height: number) => {
    if (ty + height <= textBottom) return;
    doc.addPage();
    ty = 24;
  };
  const writeLines = (lines: string[]) => {
    for (const line of lines) {
      ensureRoom(0);
      doc.text(line, marginX, ty);
      ty += 4;
    }
  };

  // SUBTOTAL
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  doc.text("SUBTOTAL", marginX, ty);
  doc.setTextColor(...INK);
  doc.text(`${formatAmount(invoice.total_amount)} ${code}`, rightX, ty, { align: "right" });

  // TOTAL (destacado, abajo a la derecha)
  ty += 16;
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text("TOTAL", rightX, ty - 7, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...NAVY);
  doc.text(`${formatAmount(invoice.total_amount)} ${code}`, rightX, ty, { align: "right" });

  // Notas
  if (invoice.notes) {
    ty += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    writeLines(noteLines);
  }

  // Datos de pago (alias/CBU, PayPal, Wise...): lo que el cliente necesita
  // para pagar sin pedirlo aparte.
  if (paymentLines.length) {
    ty += 14;
    // El título no queda solo al pie de una hoja.
    ensureRoom(5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text("Datos de pago", marginX, ty);
    ty += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...INK);
    writeLines(paymentLines);
  }

  // Pie. El documento se llama Invoice justamente porque "factura", en
  // Argentina y en el resto de la región, es un comprobante de ARCA/DGI/SII.
  // La aclaración va igual: quien lo recibe puede no conocer la diferencia.
  const footerY = pageHeight - 12;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text("Gracias por confiar en mi laburo.", marginX, footerY - 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(
    issuer?.unbranded
      ? "Detalle de horas y monto a cobrar, sin validez fiscal."
      : `Detalle de horas y monto a cobrar, sin validez fiscal. Hecho con ${SITE_NAME} · registruti.app`,
    marginX,
    footerY
  );

  return doc;
}

/** Genera y descarga el PDF del invoice. */
export function downloadInvoicePdf(data: InvoicePdfData): void {
  const doc = buildInvoicePdf(data);
  doc.save(`${data.invoice.invoice_number}.pdf`);
}
