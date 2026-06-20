export interface Point {
  x: number;
  y: number;
}

export interface Wall {
  id: string;
  start: Point;
  end: Point;
  thickness: number;
  height: number;
}

export interface Room {
  id: string;
  name: string;
  points: Point[];
  color: string;
  dimensions?: string;
  center?: Point;
}

export interface Door {
  id: string;
  position: Point;
  rotation: number;
  width: number;
  isEntrance?: boolean;
}

export interface Window {
  id: string;
  position: Point;
  rotation: number;
  width: number;
}

export interface Furniture {
  id: string;
  type: string;
  position: Point;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  color: string;
}

export interface FloorPlanData {
  walls: Wall[];
  rooms: Room[];
  doors: Door[];
  windows: Window[];
  furniture?: Furniture[];
  width: number;
  height: number;
}
