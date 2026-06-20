import { FloorPlanData, Wall, Point } from '../types';

/**
 * A purely rule-based (deterministic) conversion service.
 * It uses image processing techniques on a canvas to detect walls.
 */
export async function convertImageToFloorPlan(imageDataUrl: string): Promise<FloorPlanData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imageDataUrl;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject("Could not create canvas context");

      // Use fixed processing resolution for consistency
      const TARGET_SIZE = 1000;
      canvas.width = TARGET_SIZE;
      canvas.height = TARGET_SIZE;
      
      ctx.drawImage(img, 0, 0, TARGET_SIZE, TARGET_SIZE);
      const imageData = ctx.getImageData(0, 0, TARGET_SIZE, TARGET_SIZE);
      const data = imageData.data;

      // 1. Pre-process: Grayscale + Threshold (Detection of dark lines)
      const threshold = 120; // Adjust based on typical floor plan contrast
      const bitMap = new Uint8Array(TARGET_SIZE * TARGET_SIZE);
      
      for (let i = 0; i < data.length; i += 4) {
        const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
        bitMap[i / 4] = avg < threshold ? 1 : 0;
      }

      // 2. Rule-Based Feature Extraction:
      // Scan for horizontal and vertical line segments (walls)
      const walls: Wall[] = [];
      const minWallLength = 30; // pixels in 1000x1000 space
      const gapTolerance = 2;   // allow small gaps in lines

      // Horizontal Scan
      for (let y = 0; y < TARGET_SIZE; y++) {
        let startX = -1;
        let gaps = 0;
        
        for (let x = 0; x < TARGET_SIZE; x++) {
          if (bitMap[y * TARGET_SIZE + x] === 1) {
            if (startX === -1) startX = x;
            gaps = 0;
          } else if (startX !== -1) {
            gaps++;
            if (gaps > gapTolerance) {
              const length = x - startX;
              if (length > minWallLength) {
                // Check if this is a "thick" line or just noise
                // We'll skip complex thickness logic for now and use standard 15
                walls.push({
                  id: `h-wall-${y}-${startX}`,
                  start: { x: startX, y: y },
                  end: { x: x - gaps, y: y },
                  thickness: 15,
                  height: 250
                });
              }
              startX = -1;
              gaps = 0;
            }
          }
        }
      }

      // Vertical Scan
      for (let x = 0; x < TARGET_SIZE; x++) {
        let startY = -1;
        let gaps = 0;
        
        for (let y = 0; y < TARGET_SIZE; y++) {
          if (bitMap[y * TARGET_SIZE + x] === 1) {
            if (startY === -1) startY = y;
            gaps = 0;
          } else if (startY !== -1) {
            gaps++;
            if (gaps > gapTolerance) {
              const length = y - startY;
              if (length > minWallLength) {
                walls.push({
                  id: `v-wall-${x}-${startY}`,
                  start: { x: x, y: startY },
                  end: { x: x, y: y - gaps },
                  thickness: 15,
                  height: 250
                });
              }
              startY = -1;
              gaps = 0;
            }
          }
        }
      }

      // 3. Post-Process: Rule-Based Simplification
      // Remove redundant segments that are too close (merge logic)
      const mergedWalls = mergeOverlappingSegments(walls);

      resolve({
        walls: mergedWalls,
        rooms: [], // Rooms would need flood fill detection (complex but deterministic)
        doors: [],
        windows: [],
        width: TARGET_SIZE,
        height: TARGET_SIZE
      });
    };
    img.onerror = () => reject("Failed to load image");
  });
}

function mergeOverlappingSegments(walls: Wall[]): Wall[] {
  const result: Wall[] = [];
  const MERGE_THRESHOLD = 10;

  // Simple merging: group by axis and merge if overlapping or near
  const hWalls = walls.filter(w => Math.abs(w.start.y - w.end.y) < 2).sort((a, b) => a.start.y - b.start.y);
  const vWalls = walls.filter(w => Math.abs(w.start.x - w.end.x) < 2).sort((a, b) => a.start.x - b.start.x);

  // Group H-walls by Y coordinate
  const hGroups: { [y: number]: Wall[] } = {};
  hWalls.forEach(w => {
    const y = Math.round(w.start.y / MERGE_THRESHOLD) * MERGE_THRESHOLD;
    if (!hGroups[y]) hGroups[y] = [];
    hGroups[y].push(w);
  });

  Object.values(hGroups).forEach(group => {
    group.sort((a, b) => a.start.x - b.start.x);
    if (group.length === 0) return;
    
    let current = { ...group[0] };
    for (let i = 1; i < group.length; i++) {
        const next = group[i];
        if (next.start.x <= current.end.x + MERGE_THRESHOLD * 2) {
            current.end.x = Math.max(current.end.x, next.end.x);
        } else {
            result.push(current);
            current = { ...next };
        }
    }
    result.push(current);
  });

  // Group V-walls by X coordinate
  const vGroups: { [x: number]: Wall[] } = {};
  vWalls.forEach(w => {
    const x = Math.round(w.start.x / MERGE_THRESHOLD) * MERGE_THRESHOLD;
    if (!vGroups[x]) vGroups[x] = [];
    vGroups[x].push(w);
  });

  Object.values(vGroups).forEach(group => {
    group.sort((a, b) => a.start.y - b.start.y);
    if (group.length === 0) return;

    let current = { ...group[0] };
    for (let i = 1; i < group.length; i++) {
      const next = group[i];
      if (next.start.y <= current.end.y + MERGE_THRESHOLD * 2) {
        current.end.y = Math.max(current.end.y, next.end.y);
      } else {
        result.push(current);
        current = { ...next };
      }
    }
    result.push(current);
  });

  return result;
}
