import React, { useEffect, useRef, useState } from 'react';

interface Props {
  containerId: string;
  className?: string;
}

/**
 * Pure TypeScript RFB 3.8 (VNC) client rendered onto an HTML5 <canvas> over /ws/vnc/:id.
 * Streams real guest framebuffer pixels from QEMU (`-vnc 127.0.0.1:<port>`), Waydroid VNC, or macOS VNC,
 * and sends real PointerEvent & KeyEvent inputs directly into the running OS.
 */
export const VncCanvas: React.FC<Props> = ({ containerId, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'closed' | 'error'>('connecting');
  const [fbInfo, setFbInfo] = useState<{ w: number; h: number; name: string } | null>(null);
  const buttonsRef = useRef(0);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/vnc/${encodeURIComponent(containerId)}`);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    let buf = new Uint8Array(0);
    let stage: 'version' | 'sec-types' | 'sec-result' | 'server-init' | 'running' = 'version';
    let fbW = 0;
    let fbH = 0;

    const append = (chunk: Uint8Array) => {
      const next = new Uint8Array(buf.length + chunk.length);
      next.set(buf, 0);
      next.set(chunk, buf.length);
      buf = next;
    };

    const consume = (n: number) => {
      buf = buf.subarray(n);
    };

    const sendUpdateReq = (incremental: boolean) => {
      if (ws.readyState !== WebSocket.OPEN || fbW <= 0 || fbH <= 0) return;
      const req = new Uint8Array(10);
      const dv = new DataView(req.buffer);
      req[0] = 3; // FramebufferUpdateRequest
      req[1] = incremental ? 1 : 0;
      dv.setUint16(2, 0);
      dv.setUint16(4, 0);
      dv.setUint16(6, fbW);
      dv.setUint16(8, fbH);
      ws.send(req);
    };

    const processBuffer = () => {
      while (buf.length > 0) {
        if (stage === 'version') {
          if (buf.length < 12) return;
          consume(12);
          ws.send(new TextEncoder().encode('RFB 003.008\n'));
          stage = 'sec-types';
        } else if (stage === 'sec-types') {
          if (buf.length < 1) return;
          const count = buf[0];
          if (count === 0) {
            setStatus('error');
            ws.close();
            return;
          }
          if (buf.length < 1 + count) return;
          const types = Array.from(buf.subarray(1, 1 + count));
          consume(1 + count);
          if (!types.includes(1)) {
            setStatus('error');
            ws.close();
            return;
          }
          ws.send(new Uint8Array([1])); // SecurityType = None
          stage = 'sec-result';
        } else if (stage === 'sec-result') {
          if (buf.length < 4) return;
          const res = new DataView(buf.buffer, buf.byteOffset, 4).getUint32(0);
          consume(4);
          if (res !== 0) {
            setStatus('error');
            ws.close();
            return;
          }
          ws.send(new Uint8Array([1])); // ClientInit: shared = 1
          stage = 'server-init';
        } else if (stage === 'server-init') {
          if (buf.length < 24) return;
          const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
          const w = dv.getUint16(0);
          const h = dv.getUint16(2);
          const nameLen = dv.getUint32(20);
          if (buf.length < 24 + nameLen) return;
          const name = new TextDecoder().decode(buf.subarray(24, 24 + nameLen));
          consume(24 + nameLen);

          fbW = w;
          fbH = h;
          setFbInfo({ w, h, name });
          setStatus('connected');

          if (canvasRef.current) {
            canvasRef.current.width = w;
            canvasRef.current.height = h;
          }

          // SetPixelFormat: 32bpp, depth 24, little-endian, true-colour, RGB shifts 16/8/0 (BGRA in memory)
          const spf = new Uint8Array(20);
          const sdv = new DataView(spf.buffer);
          spf[0] = 0;
          spf[4] = 32; // bpp
          spf[5] = 24; // depth
          spf[6] = 0;  // bigEndian = false
          spf[7] = 1;  // trueColour = true
          sdv.setUint16(8, 255);
          sdv.setUint16(10, 255);
          sdv.setUint16(12, 255);
          spf[14] = 16; // R shift
          spf[15] = 8;  // G shift
          spf[16] = 0;  // B shift
          ws.send(spf);

          // SetEncodings: Raw (0) and CopyRect (1)
          const enc = new Uint8Array(12);
          const edv = new DataView(enc.buffer);
          enc[0] = 2;
          edv.setUint16(2, 2);
          edv.setInt32(4, 0);
          edv.setInt32(8, 1);
          ws.send(enc);

          stage = 'running';
          sendUpdateReq(false);
        } else {
          // Running RFB server-to-client messages
          const msgType = buf[0];
          if (msgType === 0) {
            // FramebufferUpdate
            if (buf.length < 4) return;
            const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
            const numRects = dv.getUint16(2);
            let pos = 4;
            const ctx = canvasRef.current?.getContext('2d');
            for (let r = 0; r < numRects; r++) {
              if (pos + 12 > buf.length) return;
              const rx = dv.getUint16(pos);
              const ry = dv.getUint16(pos + 2);
              const rw = dv.getUint16(pos + 4);
              const rh = dv.getUint16(pos + 6);
              const encoding = dv.getInt32(pos + 8);
              pos += 12;

              if (encoding === 0) {
                const bytesNeeded = rw * rh * 4;
                if (pos + bytesNeeded > buf.length) return;
                if (ctx && rw > 0 && rh > 0) {
                  const img = ctx.createImageData(rw, rh);
                  const dst = img.data;
                  for (let i = 0; i < bytesNeeded; i += 4) {
                    dst[i] = buf[pos + i + 2];     // R
                    dst[i + 1] = buf[pos + i + 1]; // G
                    dst[i + 2] = buf[pos + i];     // B
                    dst[i + 3] = 255;              // A
                  }
                  ctx.putImageData(img, rx, ry);
                }
                pos += bytesNeeded;
              } else if (encoding === 1) {
                if (pos + 4 > buf.length) return;
                const sx = dv.getUint16(pos);
                const sy = dv.getUint16(pos + 2);
                pos += 4;
                if (ctx && rw > 0 && rh > 0) {
                  ctx.drawImage(canvasRef.current!, sx, sy, rw, rh, rx, ry, rw, rh);
                }
              } else {
                // Unknown encoding; drop remaining buffer cleanly
                buf = new Uint8Array(0);
                return;
              }
            }
            consume(pos);
            sendUpdateReq(true);
          } else if (msgType === 2) {
            consume(1); // Bell
          } else if (msgType === 3) {
            if (buf.length < 8) return;
            const len = new DataView(buf.buffer, buf.byteOffset, 8).getUint32(4);
            if (buf.length < 8 + len) return;
            consume(8 + len);
          } else {
            buf = new Uint8Array(0);
            return;
          }
        }
      }
    };

    ws.onmessage = (ev) => {
      append(new Uint8Array(ev.data as ArrayBuffer));
      processBuffer();
    };
    ws.onerror = () => setStatus('error');
    ws.onclose = () => setStatus('closed');

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [containerId]);

  const sendPointer = (e: React.MouseEvent<HTMLCanvasElement>, buttons: number) => {
    const ws = wsRef.current;
    const canvas = canvasRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !canvas || !fbInfo) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(fbInfo.w - 1, Math.round(((e.clientX - rect.left) / rect.width) * fbInfo.w)));
    const y = Math.max(0, Math.min(fbInfo.h - 1, Math.round(((e.clientY - rect.top) / rect.height) * fbInfo.h)));
    const pkt = new Uint8Array(6);
    const dv = new DataView(pkt.buffer);
    pkt[0] = 5; // PointerEvent
    pkt[1] = buttons;
    dv.setUint16(2, x);
    dv.setUint16(4, y);
    ws.send(pkt);
  };

  const sendKey = (e: React.KeyboardEvent<HTMLCanvasElement>, down: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    e.preventDefault();
    let keysym = e.key.length === 1 ? e.key.charCodeAt(0) : 0;
    if (e.key === 'Enter') keysym = 0xff0d;
    else if (e.key === 'Backspace') keysym = 0xff08;
    else if (e.key === 'Escape') keysym = 0xff1b;
    else if (e.key === 'Tab') keysym = 0xff09;
    else if (e.key === 'ArrowLeft') keysym = 0xff51;
    else if (e.key === 'ArrowUp') keysym = 0xff52;
    else if (e.key === 'ArrowRight') keysym = 0xff53;
    else if (e.key === 'ArrowDown') keysym = 0xff54;
    if (!keysym) return;
    const pkt = new Uint8Array(8);
    const dv = new DataView(pkt.buffer);
    pkt[0] = 4; // KeyEvent
    pkt[1] = down ? 1 : 0;
    dv.setUint32(4, keysym);
    ws.send(pkt);
  };

  return (
    <div className={`relative flex h-full w-full items-center justify-center bg-black ${className}`}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        onMouseDown={(e) => {
          buttonsRef.current = 1;
          sendPointer(e, 1);
        }}
        onMouseMove={(e) => sendPointer(e, buttonsRef.current)}
        onMouseUp={(e) => {
          buttonsRef.current = 0;
          sendPointer(e, 0);
        }}
        onKeyDown={(e) => sendKey(e, true)}
        onKeyUp={(e) => sendKey(e, false)}
        className="max-h-full max-w-full cursor-crosshair object-contain outline-none"
      />
      {status !== 'connected' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 p-4 text-center text-xs text-slate-300">
          <div className="font-mono">
            {status === 'connecting' ? 'Connecting RFB/VNC framebuffer...' : `VNC stream ${status}`}
          </div>
        </div>
      )}
    </div>
  );
};
