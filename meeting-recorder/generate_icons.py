#!/usr/bin/env python3
import struct, zlib, base64

def make_png(size, color=(0, 212, 170)):
    """Generate a simple solid-color PNG with a microphone emoji-style icon."""
    w, h = size, size
    bg = (13, 17, 23)

    pixels = []
    cx, cy = w // 2, h // 2
    r_outer = int(w * 0.35)
    r_inner = int(w * 0.20)

    for y in range(h):
        row = []
        for x in range(w):
            dx, dy = x - cx, y - cy
            dist = (dx*dx + dy*dy) ** 0.5

            # Simple mic shape: rounded rectangle body
            bw, bh = int(w * 0.18), int(h * 0.32)
            bx1, bx2 = cx - bw, cx + bw
            by1, by2 = cy - bh, cy + int(bh * 0.3)

            in_body = bx1 <= x <= bx2 and by1 <= y <= by2
            in_top = dist <= bw and by1 <= y <= by1 + bw

            # Stand
            stand_x = cx - int(w * 0.04)
            stand_w = int(w * 0.08)
            stand_y = by2 + 2
            stand_h = int(h * 0.1)
            in_stand = stand_x <= x <= stand_x + stand_w and stand_y <= y <= stand_y + stand_h

            # Base
            base_w = int(w * 0.22)
            base_y = stand_y + stand_h
            in_base = (cx - base_w <= x <= cx + base_w) and (base_y <= y <= base_y + int(h * 0.04))

            if in_body or in_top or in_stand or in_base:
                row.extend(list(color) + [255])
            else:
                row.extend(list(bg) + [255])
        pixels.append(row)

    raw = b''
    for row in pixels:
        raw += b'\x00' + bytes(row)

    def chunk(name, data):
        c = struct.pack('>I', len(data)) + name + data
        return c + struct.pack('>I', zlib.crc32(name + data) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    idat = zlib.compress(raw)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', idat)
    png += chunk(b'IEND', b'')
    return png

import os
os.makedirs('public/icons', exist_ok=True)
with open('public/icons/icon-192.png', 'wb') as f:
    f.write(make_png(192))
with open('public/icons/icon-512.png', 'wb') as f:
    f.write(make_png(512))
print("Icons generated.")
