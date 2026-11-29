// Deterministic visual QR-style matrix SVG data URI generator for ticket tokens.
export function renderQrDataUrl(text, size = 140) {
  const cells = 21;
  const grid = Array.from({ length: cells }, () => Array(cells).fill(false));

  const placeFinder = (ox, oy) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const border = x === 0 || x === 6 || y === 0 || y === 6;
        const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = border || center;
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(cells - 7, 0);
  placeFinder(0, cells - 7);

  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  let idx = 0;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const inFinder = (x < 8 && y < 8) || (x >= cells - 8 && y < 8) || (x < 8 && y >= cells - 8);
      if (inFinder) continue;
      const charCode = text.charCodeAt(idx % text.length) ^ ((hash >>> (idx % 24)) & 0xff);
      grid[y][x] = ((charCode + x * 3 + y * 5) & 1) === 1;
      idx++;
    }
  }

  const rects = [];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      if (grid[y][x]) rects.push(`<rect x="${x + 2}" y="${y + 2}" width="1" height="1" fill="#0f172a"/>`);
    }
  }
  const svg = `<svg xmlns="http://w3.org" viewBox="0 0 ${cells + 4} ${cells + 4}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/>${rects.join('')}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
