// The smallest PDF that shows full-page JPEG pictures, one per page. Drawing
// the text on a canvas first keeps Greek readable without shipping a font.

const PAGE = { width: 595, height: 842 };

export type PdfPage = { jpeg: Uint8Array; width: number; height: number };

const OBJECTS_PER_PAGE = 3;
const FIRST_PAGE_OBJECT = 3;

export const buildPdf = (pages: PdfPage[]): Blob => {
  const encoder = new TextEncoder();
  const pageIds = pages.map(
    (_, index) => FIRST_PAGE_OBJECT + index * OBJECTS_PER_PAGE,
  );
  const objects: Uint8Array[][] = [
    [encoder.encode('<< /Type /Catalog /Pages 2 0 R >>')],
    [
      encoder.encode(
        `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds
          .map((id) => `${id} 0 R`)
          .join(' ')}] >>`,
      ),
    ],
  ];
  pages.forEach((page, index) => {
    objects.push(...pageObjects(page, pageIds[index], encoder));
  });

  const chunks: Uint8Array[] = [encoder.encode('%PDF-1.4\n')];
  const offsets: number[] = [];
  objects.forEach((parts, index) => {
    offsets.push(sizeOf(chunks));
    chunks.push(
      encoder.encode(`${index + 1} 0 obj\n`),
      ...parts,
      encoder.encode('\nendobj\n'),
    );
  });
  const start = sizeOf(chunks);
  chunks.push(encoder.encode(trailer(offsets, start)));

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
};

const pageObjects = (
  page: PdfPage,
  pageId: number,
  encoder: TextEncoder,
): Uint8Array[][] => {
  const drawing = `q ${PAGE.width} 0 0 ${PAGE.height} 0 0 cm /Im0 Do Q`;

  return [
    [
      encoder.encode(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
          `/Resources << /XObject << /Im0 ${pageId + 1} 0 R >> >> /Contents ${pageId + 2} 0 R >>`,
      ),
    ],
    [
      encoder.encode(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
      ),
      page.jpeg,
      encoder.encode('\nendstream'),
    ],
    [
      encoder.encode(
        `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
      ),
    ],
  ];
};

// Every entry is exactly 20 bytes, readers seek by that width.
const trailer = (offsets: number[], start: number): string => {
  const count = offsets.length + 1;
  const entries = offsets
    .map((offset) => `${offset.toString().padStart(10, '0')} 00000 n \n`)
    .join('');

  return (
    `xref\n0 ${count}\n0000000000 65535 f \n${entries}` +
    `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`
  );
};

const sizeOf = (chunks: Uint8Array[]): number =>
  chunks.reduce((total, chunk) => total + chunk.length, 0);
