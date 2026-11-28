import struct, sys, zlib
# Usage: python scripts/make-figure-diagram.py examples/technical-note/assets/index-cache.png

# A made-up diagram for the figure of the technical-note example (ADR 0102): three boxes in a row,
# the documents, the cache and the index, with arrows between them, and the cache box filled. It has
# no text, so that its alt text says what it shows. 1500 pixels wide: over 150 per inch at the full
# text width of an A4 page.
W, H = 1500, 600
white = (255, 255, 255)
ink = (31, 58, 92)
fill = (214, 228, 240)

pixels = [[white] * W for _ in range(H)]

def rect(x0, y0, x1, y1, color):
    for y in range(max(0, y0), min(H, y1)):
        row = pixels[y]
        for x in range(max(0, x0), min(W, x1)):
            row[x] = color

def box(x0, y0, x1, y1, inside, line=8):
    rect(x0, y0, x1, y1, ink)
    rect(x0 + line, y0 + line, x1 - line, y1 - line, inside)

def arrow(x0, x1, y, line=8, head=34):
    rect(x0, y - line // 2, x1 - head, y + line // 2, ink)
    for d in range(head):
        half = head - d
        rect(x1 - head + d, y - half, x1 - head + d + 1, y + half, ink)

top, bottom = 170, 430
box(60, top, 400, bottom, white)
box(580, top, 920, bottom, fill)
box(1100, top, 1440, bottom, white)
arrow(410, 570, 300)
arrow(930, 1090, 300)
# A few lines in the first and last boxes stand for documents and entries of the index.
for i in range(4):
    rect(120, 220 + i * 50, 340, 232 + i * 50, ink)
    rect(1160, 220 + i * 50, 1300 + (i % 2) * 80, 232 + i * 50, ink)

rows = [b'\x00' + b''.join(bytes(color) for color in row) for row in pixels]

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

png = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0))
       + chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b''))
open(sys.argv[1], 'wb').write(png)
