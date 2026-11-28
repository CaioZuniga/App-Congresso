"""Gera os ícones do app (PNG) sem dependências: um mini-hemiciclo em fundo escuro.
Uso: python scripts/gerar_icones.py  -> web/icones/
"""
import math
import struct
import zlib
from pathlib import Path

SAIDA = Path(__file__).resolve().parent.parent / "web" / "icones"
SAIDA.mkdir(parents=True, exist_ok=True)

FUNDO = (11, 11, 11)
CLARO = (249, 249, 247)
SIM = (57, 135, 229)
NAO = (230, 103, 103)
# (x, y, cor) no espaço 64x64 — mesmo desenho do logo em SVG
PONTOS = [(14, 44, CLARO), (18, 30, CLARO), (27, 20, CLARO), (37, 20, SIM), (46, 30, SIM), (50, 44, NAO)]


def png(caminho, n, margem=0.0, raio_canto=14):
    esc = n / 64
    px = bytearray()
    for y in range(n):
        px.append(0)
        for x in range(n):
            fx, fy = (x + 0.5) / esc, (y + 0.5) / esc
            # cantos arredondados (ícone normal) ou quadrado cheio (maskable)
            cor = FUNDO
            if raio_canto:
                cx = min(max(fx, raio_canto), 64 - raio_canto)
                cy = min(max(fy, raio_canto), 64 - raio_canto)
                if math.hypot(fx - cx, fy - cy) > raio_canto:
                    px += bytes((0, 0, 0, 0))
                    continue
            # zona segura do maskable: desenho encolhido para o centro
            gx = 32 + (fx - 32) / (1 - margem) if margem else fx
            gy = 32 + (fy - 32) / (1 - margem) if margem else fy
            for (ox, oy, c) in PONTOS:
                if math.hypot(gx - ox, gy - oy) <= 4.5:
                    cor = c
                    break
            px += bytes((*cor, 255))
    raw = zlib.compress(bytes(px), 9)

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    dados = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 6, 0, 0, 0)) + chunk(b"IDAT", raw) + chunk(b"IEND", b"")
    (SAIDA / caminho).write_bytes(dados)


png("icone-192.png", 192)
png("icone-512.png", 512)
png("icone-180.png", 180, raio_canto=0)          # iOS arredonda sozinho
png("icone-maskable-512.png", 512, margem=0.3, raio_canto=0)

(SAIDA / "icone.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b0b0b"/>'
    + "".join(f'<circle cx="{x}" cy="{y}" r="4.5" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"/>' for x, y, c in PONTOS)
    + "</svg>\n", encoding="utf-8")
print("ícones gerados em", SAIDA)
