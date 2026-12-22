"""Operações puras de matriz, NumPy e BFS 4-conexa para o grid 2D."""

from collections import deque

import numpy as np

from .config import TERRENO


def extrair_componentes(mask: np.ndarray) -> list[list[tuple[int, int]]]:
    """Extrai componentes 4-conexas de células True via busca em largura (BFS) em grids H×W."""
    H, W = mask.shape
    vis = np.zeros((H, W), dtype=bool)
    componentes: list[list[tuple[int, int]]] = []

    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if vis[y0, x0]:
            continue
        fila = deque([(y0, x0)])
        vis[y0, x0] = True
        comp: list[tuple[int, int]] = []
        while fila:
            y, x = fila.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    fila.append((ny, nx))
        componentes.append(comp)
    return componentes


def contar_vizinhos_4(mask: np.ndarray) -> np.ndarray:
    """Conta quantos vizinhos cardeais True cada célula possui."""
    m = mask.astype(np.int8)
    return (
        np.pad(m[1:, :], ((0, 1), (0, 0)))
        + np.pad(m[:-1, :], ((1, 0), (0, 0)))
        + np.pad(m[:, 1:], ((0, 0), (0, 1)))
        + np.pad(m[:, :-1], ((0, 0), (1, 0)))
    )


def erodir_4(mask: np.ndarray, passos: int = 1) -> np.ndarray:
    """Erosão morfológica 4-conexa iterativa (bordas assumidas False)."""
    out = mask.copy()
    for _ in range(passos):
        out &= (
            np.pad(out[1:, :], ((0, 1), (0, 0)))
            & np.pad(out[:-1, :], ((1, 0), (0, 0)))
            & np.pad(out[:, 1:], ((0, 0), (0, 1)))
            & np.pad(out[:, :-1], ((0, 0), (1, 0)))
        )
    return out


def dilatar_4(mask: np.ndarray, passos: int = 1) -> np.ndarray:
    """Dilatação morfológica 4-conexa iterativa."""
    out = mask.copy()
    for _ in range(passos):
        out |= (
            np.pad(out[1:, :], ((0, 1), (0, 0)))
            | np.pad(out[:-1, :], ((1, 0), (0, 0)))
            | np.pad(out[:, 1:], ((0, 0), (0, 1)))
            | np.pad(out[:, :-1], ((0, 0), (1, 0)))
        )
    return out


def mascara_orla(terra: np.ndarray) -> np.ndarray:
    """Faixa costeira de 1 célula em toda borda terra-água (8-conexa à água)."""
    agua = ~terra
    encosta_agua = np.zeros_like(terra)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0:
                continue
            src_y = slice(max(0, -dy), terra.shape[0] - max(0, dy))
            src_x = slice(max(0, -dx), terra.shape[1] - max(0, dx))
            dst_y = slice(max(0, dy), terra.shape[0] - max(0, -dy))
            dst_x = slice(max(0, dx), terra.shape[1] - max(0, -dx))
            encosta_agua[dst_y, dst_x] |= agua[src_y, src_x]
    return terra & encosta_agua


def integral(a: np.ndarray) -> np.ndarray:
    """Tabela de soma de prefixos 2D para consultas O(1) de retângulos."""
    S = np.zeros((a.shape[0] + 1, a.shape[1] + 1), dtype=np.int32)
    S[1:, 1:] = a.astype(np.int32).cumsum(0).cumsum(1)
    return S


def mapa_cabe_rect(livre: np.ndarray, w: int, h: int) -> np.ndarray:
    """Máscara booleana das posições (y, x) que acomodam um retângulo livre w (X) × h (Y)."""
    H, W = livre.shape
    ny = H - h + 1
    nx = W - w + 1
    if ny <= 0 or nx <= 0:
        return np.zeros((0, 0), dtype=bool)
    S = integral(livre)
    soma = S[h : h + ny, w : w + nx] - S[0:ny, w : w + nx] - S[h : h + ny, 0:nx] + S[0:ny, 0:nx]
    return soma == w * h


def mapa_cabe(livre: np.ndarray, f: int) -> np.ndarray:
    """Máscara booleana das posições (y, x) que acomodam um quadrado livre f×f."""
    return mapa_cabe_rect(livre, f, f)


def mapa_face_rua_rect(rua: np.ndarray, w: int, h: int, eixo_frente: str = "any") -> np.ndarray:
    """
    Máximo de células de rua adjacentes a uma face de um retângulo w (X) × h (Y).
    eixo_frente:
      - "ns": considera apenas faces Norte/Sul (largura w)
      - "ew": considera apenas faces Leste/Oeste (altura h)
      - "any": considera todas as 4 faces
    """
    H, W = rua.shape
    ny = H - h + 1
    nx = W - w + 1
    if ny <= 0 or nx <= 0:
        return np.zeros((0, 0), dtype=np.int16)
    S = integral(np.pad(rua, 1))

    def blk(dy: int, dx: int) -> np.ndarray:
        return S[dy : dy + ny, dx : dx + nx]

    topo = blk(1, w + 1) - blk(0, w + 1) - blk(1, 1) + blk(0, 1)
    base = blk(h + 2, w + 1) - blk(h + 1, w + 1) - blk(h + 2, 1) + blk(h + 1, 1)
    if eixo_frente == "ns":
        return np.maximum(topo, base).astype(np.int16)

    esq = blk(h + 1, 1) - blk(1, 1) - blk(h + 1, 0) + blk(1, 0)
    dir_ = blk(h + 1, w + 2) - blk(1, w + 2) - blk(h + 1, w + 1) + blk(1, w + 1)
    if eixo_frente == "ew":
        return np.maximum(esq, dir_).astype(np.int16)

    return np.maximum(np.maximum(topo, base), np.maximum(esq, dir_)).astype(np.int16)


def mapa_face_rua(rua: np.ndarray, f: int) -> np.ndarray:
    """Máximo de células de rua adjacentes a qualquer uma das 4 faces de um lote f×f."""
    return mapa_face_rua_rect(rua, f, f, "any")


def extrair_quadras_terreno(grid: np.ndarray) -> list[list[tuple[int, int]]]:
    """Extrai as quadras reais (componentes 4-conexas de TERRENO)."""
    return extrair_componentes(grid == TERRENO)