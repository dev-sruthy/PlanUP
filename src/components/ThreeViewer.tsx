import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { FloorPlanData } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { Maximize2, Move, RotateCcw, Sofa, Bed, Layout, Box, Plus } from 'lucide-react';
import { Furniture } from '../types';

const SCALE = 2.5;

const FURNITURE_LIBRARY = [
  { type: 'sofa', name: 'Sofa', width: 220, depth: 90, height: 85, color: '#4a5568', icon: Sofa },
  { type: 'bed', name: 'Double Bed', width: 180, depth: 210, height: 60, color: '#2d3748', icon: Bed },
  { type: 'table', name: 'Dining Table', width: 160, depth: 90, height: 75, color: '#8b4513', icon: Layout },
  { type: 'chair', name: 'Chair', width: 50, depth: 50, height: 100, color: '#718096', icon: Box },
  { type: 'cabinet', name: 'Cabinet', width: 120, depth: 45, height: 200, color: '#1a202c', icon: Layout },
];

interface ThreeViewerProps {
  data: FloorPlanData;
  onUpdate?: (data: FloorPlanData) => void;
}

export default function ThreeViewer({ data, onUpdate }: ThreeViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [transformMode, setTransformMode] = useState<'translate' | 'rotate'>('rotate');
  const [editMode, setEditMode] = useState<'none' | 'door' | 'window'>('none');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedFurnitureType, setSelectedFurnitureType] = useState<string | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformControlsRef = useRef<TransformControls | null>(null);
  const wallsGroupRef = useRef<THREE.Group | null>(null);
  const raycaster = useRef(new THREE.Raycaster());
  const mouse = useRef(new THREE.Vector2());

  const animationFrameId = useRef<number | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    // Prevent circular structure errors during telemetry
    if (canvasRef.current) {
        (canvasRef.current as any).toJSON = () => "[MainCanvas]";
    }
    if (containerRef.current) {
        (containerRef.current as any).toJSON = () => "[MainContainer]";
    }

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0xFFFFFF); // Clean white background like the image

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 10000); // Narrower FOV for architectural feel
    camera.position.set(1200, 1200, 1200);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      alpha: true
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Softer shadows
    rendererRef.current = renderer;

    // Render Windows (Keep cleanup but remove walkthrough listeners)

    // Simple Fixed Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(800, 2000, 1000);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 4096;
    directionalLight.shadow.mapSize.height = 4096;
    directionalLight.shadow.camera.left = -2000;
    directionalLight.shadow.camera.right = 2000;
    directionalLight.shadow.camera.top = 2000;
    directionalLight.shadow.camera.bottom = -2000;
    scene.add(directionalLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
    hemiLight.position.set(0, 1000, 0);
    scene.add(hemiLight);

    // Floor Mesh
    const floorGeometry = new THREE.PlaneGeometry(8000, 8000);
    const floorMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.1
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Grid Helper for better spatial awareness
    const grid = new THREE.GridHelper(8000, 50, 0x000000, 0xf0f0f0);
    grid.material.opacity = 0.05;
    grid.material.transparent = true;
    grid.position.y = 0.1;
    scene.add(grid);

    const offsetX = data.width / 2;
    const offsetZ = data.height / 2;

    const tx = (x: number) => (x - offsetX) * SCALE;
    const tz = (z: number) => (z - offsetZ) * SCALE;

    // Build Walls
    const wallsGroup = new THREE.Group();
    wallsGroupRef.current = wallsGroup;
    scene.add(wallsGroup);

    data.walls.forEach((wall, idx) => {
      const dx = (wall.end.x - wall.start.x) * SCALE;
      const dy = (wall.end.y - wall.start.y) * SCALE;
      const length = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      const geometry = new THREE.BoxGeometry(length, wall.height * 1.5, wall.thickness * SCALE);
      const material = new THREE.MeshStandardMaterial({ 
        color: selectedId === (wall.id || `wallidx_${idx}`) ? 0x3b82f6 : 0xEEEEEE, 
        roughness: 0.9,
        metalness: 0.0
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `wall_${wall.id || `wallidx_${idx}`}`;

      mesh.position.set(
        tx((wall.start.x + wall.end.x) / 2),
        (wall.height * 1.5) / 2,
        tz((wall.start.y + wall.end.y) / 2)
      );
      mesh.rotation.y = -angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      wallsGroup.add(mesh);
    });

    // Render Rooms (Floors)
    data.rooms?.forEach((room) => {
      let centerX = tx(room.center?.x || 0);
      let centerY = tz(room.center?.y || 0);

      if (room.points && room.points.length >= 3) {
        const shape = new THREE.Shape();
        let sumX = 0;
        let sumY = 0;
        room.points.forEach((p, index) => {
          const px = tx(p.x);
          const py = tz(p.y);
          if (index === 0) shape.moveTo(px, py);
          else shape.lineTo(px, py);
          sumX += p.x;
          sumY += p.y;
        });
        shape.closePath();
        
        // If center isn't explicitly set, calculate it from points
        if (!room.center) {
          centerX = tx(sumX / room.points.length);
          centerY = tz(sumY / room.points.length);
        }

        const geometry = new THREE.ShapeGeometry(shape);
        const material = new THREE.MeshStandardMaterial({ 
          color: room.color || 0x333333,
          roughness: 0.8,
          metalness: 0.2,
          side: THREE.DoubleSide
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = `room_${room.id || room.name}`;
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 2; // Keep slightly above ground
        mesh.receiveShadow = true;
        scene.add(mesh);
      } else if (room.center) {
        centerX = tx(room.center.x);
        centerY = tz(room.center.y);
      }

      // Create Room Label
      const canvas = document.createElement('canvas');
      (canvas as any).toJSON = () => "[RoomLabelCanvas]";
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = 512;
        canvas.height = 160; // Increased height
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.roundRect(64, 16, 384, 128, 40); // Increased height of pill
        ctx.fill();
        
        ctx.font = 'bold 38px sans-serif';
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        if (room.dimensions) {
          ctx.fillText(room.name.toUpperCase(), 256, 55);
          ctx.font = '30px sans-serif';
          ctx.fillStyle = '#64748b';
          ctx.fillText(room.dimensions, 256, 100);
        } else {
          ctx.fillText(room.name.toUpperCase(), 256, 80);
        }

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true });
        const sprite = new THREE.Sprite(spriteMaterial);
        
        sprite.position.set(centerX, 450, centerY);
        sprite.scale.set(240, 75, 1); // Adjusted scale
        scene.add(sprite);
      }
    });

    // Render Doors
    data.doors?.forEach((door) => {
      const geometry = new THREE.BoxGeometry(door.width * SCALE, 210 * 1.5, 15);
      const material = new THREE.MeshStandardMaterial({ 
        color: selectedId === door.id ? 0x3b82f6 : 0x8b4513,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `door_${door.id}`;
      mesh.position.set(tx(door.position.x), (105 * 1.5), tz(door.position.y));
      mesh.rotation.y = door.rotation;
      scene.add(mesh);
    });

    // Render Windows
    data.windows?.forEach((win) => {
      const geometry = new THREE.BoxGeometry(win.width * SCALE, 120 * 1.5, 10);
      const material = new THREE.MeshStandardMaterial({ 
        color: selectedId === win.id ? 0x3b82f6 : 0x87ceeb,
        transparent: true,
        opacity: 0.6
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `window_${win.id}`;
      mesh.position.set(tx(win.position.x), (150 * 1.5), tz(win.position.y));
      mesh.rotation.y = win.rotation;
      scene.add(mesh);
    });

    // Render Furniture
    data.furniture?.forEach((furniture) => {
      const geometry = new THREE.BoxGeometry(furniture.width, furniture.height, furniture.depth);
      const material = new THREE.MeshStandardMaterial({ 
        color: selectedId === furniture.id ? 0x3b82f6 : furniture.color || 0xcccccc,
        roughness: 0.7,
        metalness: 0.2
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `furniture_${furniture.id}`;
      mesh.position.set(tx(furniture.position.x), furniture.height / 2, tz(furniture.position.y));
      mesh.rotation.y = furniture.rotation;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      // Add a simple top indicator to show it's "furniture" if it's just a box
      if (furniture.type === 'table') {
        const topGeom = new THREE.BoxGeometry(furniture.width + 5, 5, furniture.depth + 5);
        const topMat = new THREE.MeshStandardMaterial({ color: furniture.color });
        const top = new THREE.Mesh(topGeom, topMat);
        top.position.y = furniture.height / 2;
        mesh.add(top);
      }
    });

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    const tControls = new TransformControls(camera, renderer.domElement);
    tControls.setMode(transformMode);
    transformControlsRef.current = tControls;
    scene.add(tControls as any);

    // Sync transform controls with OrbitControls
    tControls.addEventListener('change', () => {
      // Re-rendering happens via other state changes if needed
    });

    tControls.addEventListener('dragging-changed', (event) => {
      if (controlsRef.current) {
        controlsRef.current.enabled = !event.value;
      }

      // If dragging finished, update the state
      if (!event.value && tControls.object) {
        const object = tControls.object;
        const id = object.name.split('_')[1];
        
        // Find if it's furniture, door, or window
        const isFurniture = data.furniture?.some(f => f.id === id);
        const isDoor = data.doors?.some(d => d.id === id);
        const isWindow = data.windows?.some(w => w.id === id);

        if (isFurniture) {
          onUpdate?.({
            ...data,
            furniture: data.furniture?.map(f => f.id === id ? { 
              ...f, 
              position: { 
                x: (object.position.x / SCALE) + offsetX, 
                y: (object.position.z / SCALE) + offsetZ 
              },
              rotation: object.rotation.y
            } : f)
          });
        } else if (isDoor || isWindow) {
          const type = isDoor ? 'doors' : 'windows';
          onUpdate?.({
            ...data,
            [type]: (data[type] as any[])?.map(item => {
  if (item.id === id) {
    return {
      ...item,
      position: {
        x: (object.position.x / SCALE) + offsetX,
        y: (object.position.z / SCALE) + offsetZ
      },
      rotation: object.rotation.y
    };
  }
  return item;
})
          });
        }
      }
    });

    // Attach to selected object
    if (selectedId) {
      const target = scene.getObjectByName(`furniture_${selectedId}`) || 
                     scene.getObjectByName(`door_${selectedId}`) || 
                     scene.getObjectByName(`window_${selectedId}`);
      if (target) {
        tControls.attach(target);
        // Use the current transform mode
        tControls.setMode(transformMode); 
      }
    }

    const animate = () => {
      animationFrameId.current = requestAnimationFrame(animate);
      if (controlsRef.current) {
        controlsRef.current.update();
      }
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerRef.current);

    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
      resizeObserver.disconnect();
      
      if (transformControlsRef.current) {
        transformControlsRef.current.detach();
        transformControlsRef.current.dispose();
      }
      
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) {
            object.material.forEach(m => m.dispose());
          } else {
            object.material.dispose();
          }
          if ((object.material as any).map) (object.material as any).map.dispose();
        }
      });
      
      scene.clear();
      renderer.dispose();
    };
  }, [data, selectedId, transformMode]);

  const handlePointerDown = (e: React.MouseEvent) => {
    if (!canvasRef.current || !cameraRef.current || !wallsGroupRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    mouse.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.current.setFromCamera(mouse.current, cameraRef.current);

    // If placing something
    if (editMode !== 'none') {
      const intersects = raycaster.current.intersectObjects(wallsGroupRef.current.children);
      if (intersects.length > 0) {
        const point = intersects[0].point;
        const wall = intersects[0].object as THREE.Mesh;
        const offsetX = data.width / 2;
        const offsetZ = data.height / 2;
        
        const newItem = {
          id: Math.random().toString(36).substr(2, 9),
          position: { 
            x: (point.x / SCALE) + offsetX, 
            y: (point.z / SCALE) + offsetZ 
          },
          rotation: wall.rotation.y,
          width: 80
        };

        if (editMode === 'door') {
          onUpdate?.({
            ...data,
            doors: [...(data.doors || []), newItem]
          });
        } else {
          onUpdate?.({
            ...data,
            windows: [...(data.windows || []), newItem]
          });
        }
        setEditMode('none');
      }
      return;
    }

    // If placing furniture
    if (selectedFurnitureType) {
      const floor = sceneRef.current?.children.find(c => c.type === 'Mesh' && (c as THREE.Mesh).geometry.type === 'PlaneGeometry');
      if (floor) {
        const intersects = raycaster.current.intersectObject(floor);
        if (intersects.length > 0) {
          const point = intersects[0].point;
          const template = FURNITURE_LIBRARY.find(f => f.type === selectedFurnitureType);
          const offsetX = data.width / 2;
          const offsetZ = data.height / 2;
          
          if (template) {
            const newItem: Furniture = {
              id: Math.random().toString(36).substr(2, 9),
              type: template.type,
              position: { 
                x: (point.x / SCALE) + offsetX, 
                y: (point.z / SCALE) + offsetZ 
              },
              rotation: 0,
              width: template.width,
              depth: template.depth,
              height: template.height,
              color: template.color
            };

            onUpdate?.({
              ...data,
              furniture: [...(data.furniture || []), newItem]
            });
            setSelectedFurnitureType(null);
          }
        }
      }
      return;
    }

    // Checking for selection
    const objectsToCheck: THREE.Object3D[] = [];
    sceneRef.current?.children.forEach(o => {
      if (o.type === 'Group' && o.children.length > 0) {
        // Walls are in a group
        objectsToCheck.push(...o.children);
      } else if (o.name.startsWith('door_') || o.name.startsWith('window_') || o.name.startsWith('furniture_') || o.name.startsWith('room_')) {
        objectsToCheck.push(o);
      }
    });
    
    const intersects = raycaster.current.intersectObjects(objectsToCheck);
    if (intersects.length > 0) {
      const clickedId = intersects[0].object.name.split('_')[1];
      setSelectedId(clickedId);
    } else {
      setSelectedId(null);
    }
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    onUpdate?.({
      ...data,
      doors: data.doors?.filter(d => d.id !== selectedId),
      windows: data.windows?.filter(w => w.id !== selectedId),
      furniture: data.furniture?.filter(f => f.id !== selectedId),
      rooms: data.rooms?.filter(r => (r.id || r.name) !== selectedId),
      walls: data.walls?.filter(w => (w.id || `wallidx_${data.walls.indexOf(w)}`) !== selectedId)
    });
    setSelectedId(null);
  };

  const resetCamera = () => {
    controlsRef.current?.reset();
  };

  const isRoom = data.rooms?.some(r => (r.id || r.name) === selectedId);
  const selectedRoom = data.rooms?.find(r => (r.id || r.name) === selectedId);
  const isWall = data.walls.some(w => (w.id || `wallidx_${data.walls.indexOf(w)}`) === selectedId);
  const selectedWall = data.walls.find(w => (w.id || `wallidx_${data.walls.indexOf(w)}`) === selectedId);

  return (
    <div ref={containerRef} className="relative w-full h-full bg-[#f5f2ed] rounded-3xl overflow-hidden shadow-2xl border border-gray-200">
      <canvas 
        ref={canvasRef} 
        className="w-full h-full" 
        onPointerDown={handlePointerDown}
      />
      
      {/* Interaction Tools */}
      <div className="absolute top-6 left-6 flex flex-col gap-3">
        <div className="flex flex-col gap-2 p-2 bg-white/80 backdrop-blur-md rounded-2xl shadow-xl border border-white/40">
          <button 
            onClick={() => setEditMode(editMode === 'door' ? 'none' : 'door')}
            className={cn(
              "flex items-center gap-2 px-4 py-3 rounded-xl font-bold text-sm transition-all",
              editMode === 'door' ? "bg-blue-600 text-white" : "text-gray-700 hover:bg-gray-100"
            )}
          >
            <div className="w-2 h-4 border-2 border-current rounded-sm" />
            Place Door
          </button>
          <button 
            onClick={() => setEditMode(editMode === 'window' ? 'none' : 'window')}
            className={cn(
              "flex items-center gap-2 px-4 py-3 rounded-xl font-bold text-sm transition-all",
              editMode === 'window' ? "bg-blue-600 text-white" : "text-gray-700 hover:bg-gray-100"
            )}
          >
            <div className="w-4 h-2 border-2 border-current rounded-sm" />
            Place Window
          </button>
          <button 
            onClick={() => setShowLibrary(!showLibrary)}
            className={cn(
              "flex items-center gap-2 px-4 py-3 rounded-xl font-bold text-sm transition-all text-gray-700 hover:bg-gray-100",
              showLibrary && "bg-gray-100"
            )}
          >
            <Plus className="w-4 h-4" />
            Add Furniture
          </button>
        </div>

        {/* Furniture Library */}
        <AnimatePresence>
          {showLibrary && (
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="p-4 bg-white/90 backdrop-blur-md rounded-2xl shadow-xl border border-white/40 flex flex-col gap-2 w-64"
            >
              <span className="text-[10px] uppercase font-bold text-gray-500 mb-2">Furniture Library</span>
              <div className="grid grid-cols-1 gap-2">
                {FURNITURE_LIBRARY.map((item) => (
                  <button
                    key={item.type}
                    onClick={() => {
                      setSelectedFurnitureType(item.type);
                      setShowLibrary(false);
                      setEditMode('none');
                    }}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-xl hover:bg-gray-100 transition-all text-left",
                      selectedFurnitureType === item.type && "bg-blue-50 border-blue-200"
                    )}
                  >
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                      <item.icon className="w-5 h-5 text-gray-600" />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-gray-800">{item.name}</span>
                      <span className="text-[10px] text-gray-500">{item.width}x{item.depth}cm</span>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {selectedId && (
          <motion.button
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={deleteSelected}
            className="flex items-center gap-2 px-6 py-3 bg-red-500 text-white rounded-xl font-bold text-sm shadow-xl hover:bg-red-600"
          >
            Delete Selected
          </motion.button>
        )}
      </div>

      {/* Controls HUD */}
      <div className="absolute top-6 right-6 flex flex-col gap-3">
        <button 
          onClick={resetCamera}
          className="p-3 bg-white/80 backdrop-blur-md rounded-xl shadow-lg hover:bg-white transition-colors"
          title="Reset Camera"
        >
          <RotateCcw className="w-5 h-5 text-gray-700" />
        </button>
      </div>

      {editMode !== 'none' && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="bg-blue-600 text-white px-6 py-3 rounded-full font-bold shadow-2xl animate-pulse">
            Click on a wall to place {editMode}
          </div>
        </div>
      )}

      {selectedFurnitureType && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="bg-blue-600 text-white px-6 py-3 rounded-full font-bold shadow-2xl animate-pulse">
            Click on the floor to place {selectedFurnitureType}
          </div>
        </div>
      )}

      <div className="absolute bottom-6 left-6 flex items-center gap-4 bg-white/60 backdrop-blur-md px-6 py-3 rounded-2xl border border-white/40 shadow-xl">
        <div className="flex flex-col">
          <span className="text-[10px] uppercase font-bold tracking-widest text-gray-500">Navigation</span>
          <span className="text-sm font-semibold text-gray-800">Orbit Mode</span>
        </div>
        <div className="w-px h-8 bg-gray-300 mx-2" />
        <div className="flex gap-4">
          <div className="flex items-center gap-2">
            <Move className="w-4 h-4 text-gray-400" />
            <span className="text-xs text-gray-600 font-medium">Pan/Rotate</span>
          </div>
          <div className="flex items-center gap-2">
            <Maximize2 className="w-4 h-4 text-gray-400" />
            <span className="text-xs text-gray-600 font-medium">Zoom Scroll</span>
          </div>
        </div>
      </div>

      {/* Adjustments Tool for selected item */}
      {selectedId && (
        <div className="absolute bottom-6 right-6 flex flex-col gap-4 p-5 bg-white/90 backdrop-blur-md rounded-3xl shadow-2xl border border-white/50 w-64">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase font-black text-blue-600 tracking-widest">Adjustments</span>
            <span className="text-xs font-bold text-gray-400">Selected: {isRoom ? selectedRoom?.name : isWall ? 'Wall' : selectedId.slice(0, 5)}</span>
          </div>
          
          <div className="flex flex-col gap-3">
            {!isRoom && !isWall && selectedId && (
              <div className="flex items-center gap-2 p-1 bg-gray-100 rounded-lg">
                <button 
                  onClick={() => {
                    setTransformMode('translate');
                  }}
                  className={cn(
                    "flex-1 py-1 text-[10px] font-bold rounded-md transition-all",
                    transformMode === 'translate' ? "bg-white text-blue-600 shadow-sm" : "text-gray-500"
                  )}
                >
                  Move
                </button>
                <button 
                  onClick={() => {
                    setTransformMode('rotate');
                  }}
                  className={cn(
                    "flex-1 py-1 text-[10px] font-bold rounded-md transition-all",
                    transformMode === 'rotate' ? "bg-white text-blue-600 shadow-sm" : "text-gray-500"
                  )}
                >
                  Rotate
                </button>
              </div>
            )}

            {isRoom ? (
              <div className="flex flex-col gap-2">
                <span className="text-[10px] uppercase font-bold text-gray-500">Room Color</span>
                <div className="grid grid-cols-5 gap-2">
                  {['#1a1a1a', '#2c3e50', '#2d3436', '#34495e', '#c0392b', '#d35400', '#f39c12', '#27ae60', '#2980b9', '#8e44ad'].map(c => (
                    <button
                      key={c}
                      onClick={() => {
                        onUpdate?.({
                          ...data,
                          rooms: data.rooms?.map(r => (r.id || r.name) === selectedId ? { ...r, color: c } : r)
                        });
                      }}
                      className={cn(
                        "w-8 h-8 rounded-lg border-2 transition-all",
                        selectedRoom?.color === c ? "border-blue-600 scale-110 shadow-md" : "border-transparent"
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="mt-2">
                  <input 
                    type="color" 
                    value={selectedRoom?.color || '#333333'}
                    onChange={(e) => {
                      onUpdate?.({
                        ...data,
                        rooms: data.rooms?.map(r => (r.id || r.name) === selectedId ? { ...r, color: e.target.value } : r)
                      });
                    }}
                    className="w-full h-8 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            ) : isWall ? (
              <div className="flex flex-col gap-2">
                <span className="text-[10px] uppercase font-bold text-gray-500">Wall Thickness</span>
                <input 
                  type="range" 
                  min="5" 
                  max="50" 
                  value={selectedWall?.thickness || 15}
                  onChange={(e) => {
                    onUpdate?.({
                      ...data,
                      walls: data.walls.map(w => (w.id || `wallidx_${data.walls.indexOf(w)}`) === selectedId ? { ...w, thickness: parseInt(e.target.value) } : w)
                    });
                  }}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-gray-500 font-bold">
                  <span>Thin</span>
                  <span>{selectedWall?.thickness}px</span>
                  <span>Thick</span>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] uppercase font-bold text-gray-500">Width</span>
              <div className="flex gap-2">
                <button 
                  onClick={() => {
                    const isFurniture = data.furniture?.some(f => f.id === selectedId);
                    if (isFurniture) {
                      onUpdate?.({
                        ...data,
                        furniture: data.furniture?.map(f => f.id === selectedId ? { ...f, width: Math.max(20, f.width - 10) } : f)
                      });
                      return;
                    }
                    const itemType = data.doors?.find(d => d.id === selectedId) ? 'doors' : 'windows';
                    const currentItems = data[itemType as 'doors' | 'windows'] || [];
                    onUpdate?.({
                      ...data,
                      [itemType]: currentItems.map(item => item.id === selectedId ? { ...item, width: Math.max(20, item.width - 10) } : item)
                    });
                  }}
                  className="flex-1 h-10 flex items-center justify-center bg-gray-100 rounded-xl hover:bg-gray-200 font-bold transition-colors"
                >-</button>
                <button 
                  onClick={() => {
                    const isFurniture = data.furniture?.some(f => f.id === selectedId);
                    if (isFurniture) {
                      onUpdate?.({
                        ...data,
                        furniture: data.furniture?.map(f => f.id === selectedId ? { ...f, width: f.width + 10 } : f)
                      });
                      return;
                    }
                    const itemType = data.doors?.find(d => d.id === selectedId) ? 'doors' : 'windows';
                    const currentItems = data[itemType as 'doors' | 'windows'] || [];
                    onUpdate?.({
                      ...data,
                      [itemType]: currentItems.map(item => item.id === selectedId ? { ...item, width: item.width + 10 } : item)
                    });
                  }}
                  className="flex-1 h-10 flex items-center justify-center bg-gray-100 rounded-xl hover:bg-gray-200 font-bold transition-colors"
                >+</button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[10px] uppercase font-bold text-gray-500">Rotation</span>
              <div className="flex flex-col gap-2">
                <input 
                  type="range"
                  min="0"
                  max={Math.PI * 2}
                  step="0.01"
                  value={
                    data.furniture?.find(f => f.id === selectedId)?.rotation || 
                    data.doors?.find(d => d.id === selectedId)?.rotation || 
                    data.windows?.find(w => w.id === selectedId)?.rotation || 0
                  }
                  onChange={(e) => {
                    const rot = parseFloat(e.target.value);
                    const isFurniture = data.furniture?.some(f => f.id === selectedId);
                    if (isFurniture) {
                      onUpdate?.({
                        ...data,
                        furniture: data.furniture?.map(f => f.id === selectedId ? { ...f, rotation: rot } : f)
                      });
                      return;
                    }
                    const itemType = data.doors?.find(d => d.id === selectedId) ? 'doors' : 'windows';
                    const currentItems = data[itemType as 'doors' | 'windows'] || [];
                    onUpdate?.({
                      ...data,
                      [itemType]: currentItems.map(item => item.id === selectedId ? { ...item, rotation: rot } : item)
                    });
                  }}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex gap-2">
                  <button 
                    onClick={() => {
                      const isFurniture = data.furniture?.some(f => f.id === selectedId);
                      if (isFurniture) {
                        onUpdate?.({
                          ...data,
                          furniture: data.furniture?.map(f => f.id === selectedId ? { ...f, rotation: f.rotation - Math.PI / 12 } : f)
                        });
                        return;
                      }
                      const itemType = data.doors?.find(d => d.id === selectedId) ? 'doors' : 'windows';
                      const currentItems = data[itemType as 'doors' | 'windows'] || [];
                      onUpdate?.({
                        ...data,
                        [itemType]: currentItems.map(item => item.id === selectedId ? { ...item, rotation: item.rotation - Math.PI / 12 } : item)
                      });
                    }}
                    className="flex-1 h-10 flex items-center justify-center bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 font-bold transition-colors"
                    title="Rotate Left"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => {
                      const isFurniture = data.furniture?.some(f => f.id === selectedId);
                      if (isFurniture) {
                        onUpdate?.({
                          ...data,
                          furniture: data.furniture?.map(f => f.id === selectedId ? { ...f, rotation: f.rotation + Math.PI / 12 } : f)
                        });
                        return;
                      }
                      const itemType = data.doors?.find(d => d.id === selectedId) ? 'doors' : 'windows';
                      const currentItems = data[itemType as 'doors' | 'windows'] || [];
                      onUpdate?.({
                        ...data,
                        [itemType]: currentItems.map(item => item.id === selectedId ? { ...item, rotation: item.rotation + Math.PI / 12 } : item)
                      });
                    }}
                    className="flex-1 h-10 flex items-center justify-center bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 font-bold transition-colors"
                    title="Rotate Right"
                  >
                    <RotateCcw className="w-4 h-4 scale-x-[-1]" />
                  </button>
                </div>
              </div>
            </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* "360 ROTATION" Banner */}
      <AnimatePresence>
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          className="absolute top-1/2 -right-4 -translate-y-1/2 origin-right rotate-90"
        >
          <div className="bg-[#2c3e50] text-white px-8 py-3 rounded-t-xl font-bold tracking-[0.2em] text-sm shadow-2xl">
            ROTATION 360°
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
