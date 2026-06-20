import React, { useState, useRef, useEffect, useCallback } from 'react';
import { FloorPlanData, Wall, Point, Door, Window } from '../types';
import { MousePointer2, Pencil, Trash2, DoorOpen, Square, ZoomIn, ZoomOut, Maximize2, Type } from 'lucide-react';
import { cn } from '../lib/utils';

interface FloorPlanEditorProps {
  data: FloorPlanData;
  onUpdate: (data: FloorPlanData) => void;
  referenceImage: string | null;
}

type Tool = 'select' | 'wall' | 'door' | 'window' | 'eraser' | 'room';

export default function FloorPlanEditor({ data, onUpdate, referenceImage }: FloorPlanEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [tool, setTool] = useState<Tool>('wall');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });
  
  const [drawingWallStart, setDrawingWallStart] = useState<Point | null>(null);
  const [hoverPos, setHoverPos] = useState<Point | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [snapToGrid, setSnapToGrid] = useState(true);
  const gridSize = 20;

  // Sync canvas size to container
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current && canvasRef.current) {
        canvasRef.current.width = containerRef.current.clientWidth;
        canvasRef.current.height = containerRef.current.clientHeight;
        draw();
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const screenToWorld = useCallback((x: number, y: number) => {
    if (!canvasRef.current) return { x, y };
    const worldX = (x - offset.x) / zoom;
    const worldY = (y - offset.y) / zoom;

    if (snapToGrid) {
      return {
        x: Math.round(worldX / gridSize) * gridSize,
        y: Math.round(worldY / gridSize) * gridSize
      };
    }
    return { x: worldX, y: worldY };
  }, [offset, zoom, snapToGrid]);

  const worldToScreen = useCallback((x: number, y: number) => {
    return {
      x: x * zoom + offset.x,
      y: y * zoom + offset.y
    };
  }, [offset, zoom]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw Background/Reference
    if (referenceImage) {
        const img = new Image();
        img.src = referenceImage;
        // This is simplified, for production we'd cache the image object
        const drawRef = () => {
             ctx.save();
             ctx.globalAlpha = 0.3;
             const { x, y } = worldToScreen(0, 0);
             ctx.drawImage(img, x, y, data.width * zoom, data.height * zoom);
             ctx.restore();
        };
        if (img.complete) drawRef(); else img.onload = drawRef;
    }

    // Draw Grid
    if (snapToGrid) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      const startX = Math.floor((-offset.x / zoom) / gridSize) * gridSize;
      const endX = Math.ceil((canvas.width - offset.x) / zoom / gridSize) * gridSize;
      const startY = Math.floor((-offset.y / zoom) / gridSize) * gridSize;
      const endY = Math.ceil((canvas.height - offset.y) / zoom / gridSize) * gridSize;

      for (let x = startX; x <= endX; x += gridSize) {
        const p1 = worldToScreen(x, startY);
        const p2 = worldToScreen(x, endY);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      for (let y = startY; y <= endY; y += gridSize) {
        const p1 = worldToScreen(startX, y);
        const p2 = worldToScreen(endX, y);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // Draw Walls
    data.walls.forEach(wall => {
      const p1 = worldToScreen(wall.start.x, wall.start.y);
      const p2 = worldToScreen(wall.end.x, wall.end.y);
      
      const isSelected = selectedId === wall.id;
      
      ctx.beginPath();
      ctx.strokeStyle = isSelected ? '#3b82f6' : '#1e293b';
      ctx.lineWidth = Math.max(2, wall.thickness * zoom);
      ctx.lineCap = 'round';
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Endpoints
      ctx.fillStyle = isSelected ? '#3b82f6' : '#94a3b8';
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, 4 * zoom, 0, Math.PI * 2);
      ctx.arc(p2.x, p2.y, 4 * zoom, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Doors & Windows
    [...(data.doors || []), ...(data.windows || [])].forEach(item => {
        const p = worldToScreen(item.position.x, item.position.y);
        const isDoor = 'isEntrance' in item;
        const isSelected = selectedId === item.id;
        
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(item.rotation);
        
        ctx.fillStyle = isSelected ? '#3b82f6' : (isDoor ? '#f97316' : '#0ea5e9');
        const w = (item.width * zoom) / 2;
        ctx.fillRect(-w, -5 * zoom, item.width * zoom, 10 * zoom);
        
        ctx.restore();
    });

    // Draw Rooms
    data.rooms?.forEach(room => {
        const p = worldToScreen(room.center.x, room.center.y);
        ctx.fillStyle = '#3b82f6';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(room.name, p.x, p.y);
    });

    // Draw Preview
    if (drawingWallStart && hoverPos) {
      const p1 = worldToScreen(drawingWallStart.x, drawingWallStart.y);
      const p2 = worldToScreen(hoverPos.x, hoverPos.y);
      ctx.beginPath();
      ctx.strokeStyle = '#3b82f6';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 15 * zoom;
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

  }, [data, referenceImage, zoom, offset, drawingWallStart, hoverPos, selectedId, worldToScreen, snapToGrid]);

  useEffect(() => {
    draw();
  }, [draw]);

  const handleMouseDown = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      setIsPanning(true);
      setLastMousePos({ x: e.clientX, y: e.clientY });
      return;
    }

    const world = screenToWorld(x, y);

    if (tool === 'wall') {
      if (!drawingWallStart) {
        setDrawingWallStart(world);
      } else {
        const newWall: Wall = {
          id: `wall-${Date.now()}`,
          start: drawingWallStart,
          end: world,
          thickness: 15,
          height: 250
        };
        onUpdate({ ...data, walls: [...data.walls, newWall] });
        if (!e.shiftKey) {
            setDrawingWallStart(null);
        } else {
            setDrawingWallStart(world);
        }
      }
    } else if (tool === 'eraser') {
        const threshold = 10 / zoom;
        const newWalls = data.walls.filter(w => {
            const dist = distToSegment(world, w.start, w.end);
            return dist > threshold;
        });
        const newDoors = data.doors.filter(d => {
            const dist = Math.hypot(d.position.x - world.x, d.position.y - world.y);
            return dist > threshold * 2;
        });
        const newWindows = data.windows.filter(w => {
            const dist = Math.hypot(w.position.x - world.x, w.position.y - world.y);
            return dist > threshold * 2;
        });
        onUpdate({ ...data, walls: newWalls, doors: newDoors, windows: newWindows });
    } else if (tool === 'door' || tool === 'window') {
        const newItem = {
            id: `${tool}-${Date.now()}`,
            position: world,
            rotation: 0,
            width: 80
        };
        if (tool === 'door') {
            onUpdate({ ...data, doors: [...(data.doors || []), newItem] });
        } else {
            onUpdate({ ...data, windows: [...(data.windows || []), newItem] });
        }
    } else if (tool === 'room') {
        const name = prompt("Room Name?", "Living Room");
        if (name) {
            const newRoom = {
                id: `room-${Date.now()}`,
                name: name,
                color: '#f8fafc',
                points: [], // In this simplified mode, center is enough for label
                center: world,
                dimensions: ""
            };
            onUpdate({ ...data, rooms: [...(data.rooms || []), newRoom] });
        }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (isPanning) {
      setOffset({
        x: offset.x + (e.clientX - lastMousePos.x),
        y: offset.y + (e.clientY - lastMousePos.y)
      });
      setLastMousePos({ x: e.clientX, y: e.clientY });
      return;
    }

    let world = screenToWorld(x, y);

    // Rule: Orthogonal snapping if shift is held
    if (drawingWallStart && e.shiftKey) {
        const dx = Math.abs(world.x - drawingWallStart.x);
        const dy = Math.abs(world.y - drawingWallStart.y);
        if (dx > dy) world.y = drawingWallStart.y;
        else world.x = drawingWallStart.x;
    }

    setHoverPos(world);
  };

  useEffect(() => {
    const handleMouseUp = () => setIsPanning(false);
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  return (
    <div className="flex flex-col h-full bg-white">
      <div className="flex border-b border-gray-100 p-2 gap-2 bg-gray-50/50">
        <ToolButton active={tool === 'select'} icon={<MousePointer2 className="w-4 h-4" />} onClick={() => setTool('select')} />
        <ToolButton active={tool === 'wall'} icon={<Pencil className="w-4 h-4" />} onClick={() => setTool('wall')} />
        <ToolButton active={tool === 'door'} icon={<DoorOpen className="w-4 h-4" />} onClick={() => setTool('door')} />
        <ToolButton active={tool === 'window'} icon={<Square className="w-4 h-4" />} onClick={() => setTool('window')} />
        <ToolButton active={tool === 'room'} icon={<Type className="w-4 h-4" />} onClick={() => setTool('room')} />
        <ToolButton active={tool === 'eraser'} icon={<Trash2 className="w-4 h-4" />} onClick={() => setTool('eraser')} />
        
        <div className="w-px h-6 bg-gray-200 mx-1 self-center" />
        
        <ToolButton active={snapToGrid} icon={<span className="text-[10px] font-bold">GRID</span>} onClick={() => setSnapToGrid(!snapToGrid)} />
        
        <div className="flex-1" />
        
        <div className="flex items-center gap-4 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            <div className="flex items-center gap-1"><span className="p-1 px-1.5 bg-gray-200 rounded text-gray-600">Shift</span> for Ortho</div>
            <div className="flex items-center gap-1"><span className="p-1 px-1.5 bg-gray-200 rounded text-gray-600">Scroll</span> to Zoom</div>
        </div>

        <button onClick={() => setZoom(z => z * 1.2)} className="p-2 hover:bg-white rounded-lg transition-all"><ZoomIn className="w-4 h-4" /></button>
        <button onClick={() => setZoom(z => z / 1.2)} className="p-2 hover:bg-white rounded-lg transition-all"><ZoomOut className="w-4 h-4" /></button>
        <button onClick={() => { setZoom(1); setOffset({x:0, y:0}); }} className="p-2 hover:bg-white rounded-lg transition-all"><Maximize2 className="w-4 h-4" /></button>
      </div>

      <div 
        ref={containerRef}
        className="flex-1 relative overflow-hidden bg-[#fbfbfb] cursor-crosshair"
        onWheel={(e) => {
            const zoomIn = e.deltaY < 0;
            const factor = zoomIn ? 1.1 : 0.9;
            setZoom(z => Math.max(0.1, Math.min(5, z * factor)));
        }}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          className="absolute inset-0"
        />
      </div>
    </div>
  );
}

function ToolButton({ active, icon, onClick }: { active: boolean, icon: React.ReactNode, onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "p-3 rounded-xl transition-all duration-300 flex items-center justify-center",
        active ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "bg-white text-gray-600 hover:bg-gray-100 shadow-sm border border-gray-100"
      )}
    >
      {icon}
    </button>
  );
}

function distToSegment(p: Point, v: Point, w: Point) {
  const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
  if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
}
