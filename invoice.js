import { ist } from "./payments.js";

// A single A4 page. Keep Latin text selectable. Render other scripts using
// the browser's font shaping so names in Indian languages stay readable.
export async function invoicePDF({ id, plan, amount, receipt }) {
  if (!receipt) throw Error("A verified credit is required.");
  const { invoice, customer, reference, paid } = receipt;
  const ink = "0.063 0.067 0.078",
    blue = "0.14 0.28 1",
    muted = "0.32 0.36 0.43",
    white = "1 1 1";
  const ops = [],
    images = [];
  const box = (x, y, w, h, color) =>
    ops.push(`${color} rg ${x} ${842 - y - h} ${w} ${h} re f`);
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const measure = (s, size, bold) => {
    ctx.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
    return ctx.measureText(s).width;
  };
  async function line(
    s,
    x,
    y,
    size = 11,
    bold = false,
    color = ink,
    width = 490,
  ) {
    s = String(s).replace(/\s/g, " ");
    size = Math.min(size, (size * width) / Math.max(1, measure(s, size, bold)));
    if (/^[\x20-\x7e]*$/.test(s)) {
      const safe = s.replace(/[\\()]/g, "\\$&");
      ops.push(
        `BT /F${bold ? 2 : 1} ${size.toFixed(2)} Tf ${color} rg ${x} ${842 - y} Td (${safe}) Tj ET`,
      );
    } else {
      const w = Math.ceil(measure(s, size, bold)) + 6,
        h = Math.ceil(2 * size);
      canvas.width = w * 4;
      canvas.height = h * 4;
      ctx.scale(4, 4);
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#101114";
      ctx.font = (bold ? "bold " : "") + size + "px sans-serif";
      ctx.fillText(s, 0, size * 1.35, w);
      const bytes = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.98),
      );
      images.push({ bytes, w: canvas.width, h: canvas.height });
      ops.push(
        `q ${w} 0 0 ${h} ${x} ${842 - y - h + size * 1.35} cm /I${images.length} Do Q`,
      );
    }
  }
  const price =
    "INR " +
    (amount / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });
  box(0, 0, 595, 9, blue);
  await line("INFLUEAD", 44, 64, 25, true, blue);
  await line("INVOICE", 413, 64, 30, true);
  await line("West Bengal, India", 44, 87, 11);
  await line("influead@outlook.com", 44, 104);
  box(454, 80, 96, 28, "0.898 1 0.329");
  await line("PAID / UPI", 472, 99, 11, true);
  box(44, 138, 506, 1, ink);
  await line("INVOICE NUMBER", 44, 167, 9, true, muted);
  await line(invoice, 44, 187, 10, true);
  await line("PAYMENT DATE", 375, 167, 9, true, muted);
  await line(ist(paid), 375, 187, 10, true, ink, 170);
  await line("BILLED TO", 44, 232, 9, true, blue);
  let y = 258;
  for (const key of ["brand", "name", "email", "phone"]) {
    const value = customer[key],
      size = key === "brand" ? 16 : 11;
    let part = "";
    for (const c of value) {
      if (measure(part + c, size, key === "brand") > 475) {
        await line(part, 44, y, size, key === "brand");
        y += 21;
        part = "";
      }
      part += c;
    }
    await line(part, 44, y, size, key === "brand");
    y += 21;
  }
  box(44, 414, 506, 38, ink);
  await line("AGENCY SERVICE", 58, 438, 10, true, white);
  await line("AMOUNT", 423, 438, 10, true, white);
  await line(plan + " package", 58, 484, 16, true);
  await line(price, 423, 484, 13, true, ink, 115);
  await line("Influencer campaign services", 58, 506, 11, false, muted);
  box(44, 532, 506, 60, "0.74 0.89 1");
  await line("Total paid", 58, 569, 17, true);
  await line(price, 406, 569, 16, true, ink, 138);
  await line("ORDER ID", 44, 640, 9, true, muted);
  await line(id, 44, 660, 11);
  await line("UPI TRANSACTION REFERENCE", 360, 640, 9, true, muted);
  await line(reference, 360, 660, 12, true);
  await line(
    "Bank credit confirmed by Influead on " + ist(receipt.confirmed),
    44,
    705,
    10,
    false,
    muted,
  );
  box(44, 752, 506, 1, blue);
  await line("Thank you for choosing Influead.", 44, 781, 14, true, blue);
  await line("influead.pages.dev", 445, 781, 11, false, muted);
  const stream = ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 6 0 R /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << ${images.map((_, i) => "/I" + (i + 1) + " " + (i + 7) + " 0 R").join(" ")} >> >> >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ...images.map(
      ({ w, h, bytes }) =>
        new Blob([
          `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.size} >>\nstream\n`,
          bytes,
          "\nendstream",
        ]),
    ),
  ];
  let pdf = new Blob(["%PDF-1.4\n"]),
    xref = "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    xref += String(pdf.size).padStart(10, "0") + " 00000 n \n";
    pdf = new Blob([pdf, i + 1 + " 0 obj\n", obj, "\nendobj\n"]);
  });
  return new Blob(
    [
      pdf,
      xref,
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.size}\n%%EOF\n`,
    ],
    { type: "application/pdf" },
  );
}
