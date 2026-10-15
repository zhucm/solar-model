export const parameters = Object.freeze({
  moduleLength: 2384, moduleWidth: 1303, moduleThickness: 33,
  rowsPerSlope: 3, columns: 18, gap: 5, slopeDegrees: 5,
  minColumnHeight: 3000, maxFrameSpacing: 3700, maxRowSpacing: 3600,
  eastWestInset: 600, northSouthInset: 750,
  columnEastWest: 80, columnNorthSouth: 100, baseSize: 250,
  ribHeight: 100, ribReach: 50,
});

export function calculateLayout(p = parameters) {
  const angle = p.slopeDegrees * Math.PI / 180;
  const width = p.columns * p.moduleWidth + (p.columns - 1) * p.gap;
  const slopeLength = p.rowsPerSlope * p.moduleLength + (p.rowsPerSlope - 1) * p.gap;
  const depth = 2 * slopeLength * Math.cos(angle) + p.gap;
  const frameSpan = width - 2 * p.eastWestInset;
  const rowSpan = depth - 2 * p.northSouthInset;
  const frameCount = Math.ceil(frameSpan / p.maxFrameSpacing) + 1;
  let rowCount = Math.ceil(rowSpan / p.maxRowSpacing) + 1;
  if (rowCount % 2) rowCount += 1;
  const frameSpacing = frameSpan / (frameCount - 1);
  const rowSpacing = rowSpan / (rowCount - 1);
  const xs = Array.from({ length: frameCount }, (_, i) => -frameSpan / 2 + i * frameSpacing);
  const zs = Array.from({ length: rowCount }, (_, i) => -rowSpan / 2 + i * rowSpacing);
  const outerZ = rowSpan / 2;
  const columnHalfDepth = p.columnNorthSouth / 2;
  // Lowest top edge of the outermost column is exactly the specified height.
  const topAt = (z) => p.minColumnHeight + (outerZ + columnHalfDepth - Math.abs(z)) * Math.tan(angle);
  const columns = zs.flatMap((z, row) => xs.map((x, frame) => {
    const perimeter = row === 0 || row === rowCount - 1 || frame === 0 || frame === frameCount - 1;
    const edgeHeights = [topAt(z - columnHalfDepth), topAt(z + columnHalfDepth)];
    return {
      id: `C${row + 1}-${frame + 1}`, row, frame, x, z, perimeter,
      centerHeight: topAt(z), lowHeight: Math.min(...edgeHeights), highHeight: Math.max(...edgeHeights),
      edgeHeights, ribCount: perimeter || topAt(z) >= 4500 ? 4 : 0,
    };
  }));
  return { p, angle, width, depth, slopeLength, frameCount, rowCount, frameSpacing, rowSpacing, xs, zs, columns, topAt };
}

export function validateLayout(layout) {
  const { p, columns, frameSpacing, rowSpacing } = layout;
  const checks = [
    ['沿檩条柱跨≤3700', frameSpacing <= p.maxFrameSpacing],
    ['沿斜梁柱跨≤3600', rowSpacing <= p.maxRowSpacing],
    ['柱网避开屋脊', columns.every(c => Math.abs(c.z) > p.columnNorthSouth / 2)],
    ['最低柱顶边3000', Math.abs(Math.min(...columns.map(c => c.lowHeight)) - p.minColumnHeight) < 1e-7],
    ['全部柱高≤6000', columns.every(c => c.highHeight <= 6000)],
    ['东西悬挑≤650', p.eastWestInset <= 650],
    ['南北悬挑≤800', p.northSouthInset / Math.cos(layout.angle) <= 800],
    ['外围四面加劲', columns.filter(c => c.perimeter).every(c => c.ribCount === 4)],
  ];
  return checks.map(([name, pass]) => ({ name, pass }));
}
