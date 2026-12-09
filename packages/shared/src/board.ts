export type RoomRole = "owner" | "moderator" | "member";

export type DrawingTool =
  | "select"
  | "pencil"
  | "brush"
  | "eraser"
  | "line"
  | "arrow"
  | "rect"
  | "roundedRect"
  | "circle"
  | "ellipse"
  | "triangle"
  | "polygon"
  | "text"
  | "fill"
  | "image"
  | "sticker"
  | "pan";

export type FillStyle =
  | { type: "solid"; color: string }
  | { type: "transparent" }
  | {
      type: "gradient";
      from: string;
      to: string;
      angle: number;
    };

export interface BaseBoardElement {
  id: string;
  type: string;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  zIndex: number;
  groupId?: string | null;
  createdBy: string;
  updatedAt: number;
}

export interface StrokeElement extends BaseBoardElement {
  type: "stroke";
  variant: "pencil" | "brush";
  points: number[];
  stroke: string;
  strokeWidth: number;
  tension: number;
}

export interface ShapeElement extends BaseBoardElement {
  type: "shape";
  shapeKind: "rect" | "roundedRect" | "circle" | "ellipse" | "triangle" | "polygon";
  width: number;
  height: number;
  cornerRadius?: number;
  sides?: number;
  stroke: string;
  strokeWidth: number;
  fill: FillStyle;
}

export interface ConnectorElement extends BaseBoardElement {
  type: "connector";
  connectorKind: "line" | "arrow";
  points: number[];
  stroke: string;
  strokeWidth: number;
  dash?: number[];
}

export interface TextElement extends BaseBoardElement {
  type: "text";
  text: string;
  width: number;
  fontSize: number;
  fontFamily: string;
  fontStyle: "normal" | "bold" | "italic" | "bold italic";
  align: "left" | "center" | "right";
  fill: string;
}

export interface MediaElement extends BaseBoardElement {
  type: "image" | "sticker" | "gif";
  src: string;
  width: number;
  height: number;
  label?: string;
}

export interface RasterPatchElement extends BaseBoardElement {
  type: "rasterFill";
  src: string;
  width: number;
  height: number;
}

export type BoardElement =
  | StrokeElement
  | ShapeElement
  | ConnectorElement
  | TextElement
  | MediaElement
  | RasterPatchElement;

export type EphemeralPreviewElement = Omit<BoardElement, "zIndex" | "updatedAt">;

export interface BoardMeta {
  backgroundColor: string;
  showGrid: boolean;
  gridStyle: "dots" | "lines";
  isLocked: boolean;
}

export interface AwarenessUser {
  id: string;
  username: string;
  avatarUrl: string | null;
  color: string;
  role: RoomRole;
  isGuest: boolean;
}

export interface AwarenessState {
  user: AwarenessUser;
  cursor: { x: number; y: number } | null;
  activeTool: DrawingTool;
  activeColor: string;
  isDrawing: boolean;
  previewElement: EphemeralPreviewElement | null;
  lastActiveAt: number;
}

export interface RoomSummary {
  id: string;
  roomCode: string;
  roomName: string;
  description: string;
  ownerId: string;
  isPublic: boolean;
  isLocked: boolean;
  maxPlayers: number;
  backgroundColor: string;
  createdAt: string;
  updatedAt: string;
  memberCount?: number;
  myRole?: RoomRole;
}

export interface ChatMessageDTO {
  id: string;
  roomId: string;
  senderId: string;
  senderUsername: string;
  senderAvatarUrl: string | null;
  senderIsGuest: boolean;
  messageType: "text" | "gif" | "sticker" | "system";
  content: string;
  mediaUrl: string | null;
  isDeleted: boolean;
  createdAt: string;
  reactions: Array<{
    emoji: string;
    count: number;
    reactedByMe: boolean;
  }>;
}
