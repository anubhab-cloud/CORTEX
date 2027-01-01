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
