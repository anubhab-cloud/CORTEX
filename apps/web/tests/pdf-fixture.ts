// Tiny, original selectable-text PDFs with real xref tables.
export function paper(lines: string[], extraBytes = 0) {
  const escape = (value: string) => value.replace(/[()\\]/g, "\\$&");
  const stream =
    "BT /F1 12 Tf 50 740 Td " +
    lines
      .map((line, i) => (i ? "0 -22 Td " : "") + "(" + escape(line) + ") Tj")
      .join("\n") +
    "\nET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " +
      Buffer.byteLength(stream) +
      " >>\nstream\n" +
      stream +
      "endstream",
  ];
  if (extraBytes) {
    const payload = "x".repeat(extraBytes);
    objects.push(
      `<< /Length ${payload.length} >>\nstream\n${payload}\nendstream`,
    );
  }
  let value = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(value));
    value += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  });
  const xref = Buffer.byteLength(value);
  value +=
    "xref\n0 " +
    offsets.length +
    "\n0000000000 65535 f \n" +
    offsets
      .slice(1)
      .map((offset) => String(offset).padStart(10, "0") + " 00000 n \n")
      .join("") +
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  return Buffer.from(value);
}

// Three distinct scan pages, each backed by a real uncompressed RGB image
// (not appended padding). Enough bytes to exceed the former 2 MB ceiling.
export function scannedBook(pageCount = 3) {
  const kids = Array.from({ length: pageCount }, (_, i) => `${3 + i * 3} 0 R`);
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pageCount} >>`,
  ];
  for (let i = 0; i < pageCount; i++) {
    const n = i * 3 + 3;
    const image = Buffer.alloc(400 * 650 * 3, 255);
    // Different lines per page, like a high-contrast page of notes.
    for (let y = 40; y < 600; y += 24)
      image.fill(30 + i * 20, (y * 400 + 20) * 3, (y * 400 + 350 - i * 40) * 3);
    const ops = "q 400 0 0 650 0 0 cm /Im Do Q";
    objs.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 650] /Resources << /XObject << /Im ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`,
      `<< /Type /XObject /Subtype /Image /Width 400 /Height 650 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${image.length} >>\nstream\n${image.toString("latin1")}\nendstream`,
      `<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`,
    );
  }
  let data = "%PDF-1.4\n";
  const offsets = objs.map((obj, i) => {
    const at = data.length;
    data += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    return at;
  });
  const start = data.length;
  data += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(data, "latin1");
}
