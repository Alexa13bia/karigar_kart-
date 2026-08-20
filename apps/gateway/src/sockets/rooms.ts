import { WebSocket } from 'ws';

/**
 * Room management for WebSocket conversations.
 * Maps conversation/room IDs to connected users.
 */

// Room ID => Map<userId, WebSocket>
const rooms = new Map<string, Map<string, WebSocket>>();

// User ID => Set of room IDs
const userRooms = new Map<string, Set<string>>();

// User ID => WebSocket (for direct user notifications)
const userSockets = new Map<string, WebSocket>();

/**
 * Join a conversation room.
 */
export function joinRoom(roomId: string, userId: string, ws: WebSocket): void {
  // Add to room
  if (!rooms.has(roomId)) {
    rooms.set(roomId, new Map());
  }
  rooms.get(roomId)!.set(userId, ws);

  // Track user's rooms
  if (!userRooms.has(userId)) {
    userRooms.set(userId, new Set());
  }
  userRooms.get(userId)!.add(roomId);

  // Track user socket for direct messages
  userSockets.set(userId, ws);

  console.log(`[Rooms] User ${userId} joined room ${roomId}`);
}

/**
 * Leave all rooms (on disconnect).
 */
export function leaveAllRooms(userId: string, ws: WebSocket): void {
  const userRoomSet = userRooms.get(userId);
  if (userRoomSet) {
    for (const roomId of userRoomSet) {
      const room = rooms.get(roomId);
      if (room) {
        room.delete(userId);
        if (room.size === 0) {
          rooms.delete(roomId);
        }
      }
    }
    userRooms.delete(userId);
  }

  userSockets.delete(userId);
  console.log(`[Rooms] User ${userId} left all rooms`);
}

/**
 * Broadcast a message to all users in a room EXCEPT the sender.
 */
export function broadcastToRoom(roomId: string, senderId: string, data: any): void {
  const room = rooms.get(roomId);
  if (!room) return;

  const message = JSON.stringify(data);

  for (const [userId, ws] of room.entries()) {
    if (userId !== senderId && ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

/**
 * Broadcast a message to ALL users in a room (including sender).
 */
export function broadcastToAll(roomId: string, data: any): void {
  const room = rooms.get(roomId);
  if (!room) return;

  const message = JSON.stringify(data);

  for (const [, ws] of room.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

/**
 * Send a message directly to a specific user by ID.
 * Used for escrow state change notifications.
 */
export function sendToUser(userId: string, data: any): void {
  const ws = userSockets.get(userId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

/**
 * Get the number of users in a room.
 */
export function getRoomSize(roomId: string): number {
  return rooms.get(roomId)?.size || 0;
}
