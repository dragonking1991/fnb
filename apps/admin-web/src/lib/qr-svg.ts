import 'server-only';
import { encodeQR } from 'qr';

export interface QrSvgPath {
  /** Width and height in modules, quiet zone included. */
  readonly size: number;
  /** One SVG path of the dark modules (rows merged into runs). */
  readonly path: string;
}

/**
 * QR code as plain SVG path data, rendered with React elements (no injected
 * markup). Error correction "quartile" survives the scratches and stains of
 * a table card; the 4-module quiet zone is what scanners expect.
 */
export function qrSvgPath(text: string): QrSvgPath {
  const rows = encodeQR(text, 'raw', { ecc: 'quartile', border: 4 });
  let path = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x += 1;
      path += `M${start} ${y}h${x - start + 1}v1H${start}z`;
    }
  });
  return { size: rows.length, path };
}
