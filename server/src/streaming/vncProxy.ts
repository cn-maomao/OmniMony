import net from 'node:net';
import type { IncomingMessage } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

/**
 * Real raw-TCP RFB/VNC <-> WebSocket binary proxy.
 * Bridges QEMU `-vnc 127.0.0.1:<port>`, Waydroid/Weston VNC, or macOS VNC directly into the Web/Desktop RFB canvas.
 */
export function attachVncWebSocketProxy(
  wss: WebSocketServer,
  resolveTarget: (containerId: string) => { host: string; port: number } | null
): void {
  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const urlPath = req.url || '';
    const match = urlPath.match(/^\/ws\/vnc\/([^/?]+)/);
    if (!match) return;

    const containerId = decodeURIComponent(match[1]);
    const target = resolveTarget(containerId);
    if (!target) {
      ws.close(1008, 'No active VNC server for container');
      return;
    }

    const tcp = net.createConnection({ host: target.host, port: target.port });
    tcp.setNoDelay(true);

    tcp.on('data', (chunk: Buffer) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(chunk, { binary: true });
      }
    });

    tcp.on('error', (err) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, `VNC TCP error: ${err.message}`);
      }
    });

    tcp.on('close', () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'VNC session closed');
      }
    });

    ws.on('message', (data: Buffer | ArrayBuffer | Buffer[]) => {
      if (tcp.destroyed) return;
      if (Buffer.isBuffer(data)) {
        tcp.write(data);
      } else if (Array.isArray(data)) {
        tcp.write(Buffer.concat(data));
      } else {
        tcp.write(Buffer.from(data));
      }
    });

    ws.on('close', () => {
      if (!tcp.destroyed) tcp.destroy();
    });

    ws.on('error', () => {
      if (!tcp.destroyed) tcp.destroy();
    });
  });
}
