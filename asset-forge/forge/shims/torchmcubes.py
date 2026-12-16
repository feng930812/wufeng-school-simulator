"""Drop-in replacement for torchmcubes (needs a CUDA build that fails on Windows/sm_120).

TripoSR only calls marching_cubes(volume, threshold) -> (verts[N,3] float, faces[M,3] long).
PyMCubes runs on CPU; for a 256^3 grid it takes ~1 s, negligible next to the network.
"""
import mcubes
import numpy as np
import torch


def marching_cubes(volume: torch.Tensor, threshold: float):
    vol = volume.detach().float().cpu().numpy()
    verts, faces = mcubes.marching_cubes(vol, threshold)
    # torchmcubes returns (z, y, x)-ordered coordinates (TripoSR swaps them back) and the
    # opposite triangle winding; match both so normals point outwards.
    verts = verts[:, [2, 1, 0]].astype(np.float32)
    faces = faces[:, [0, 2, 1]].astype(np.int64)
    return torch.from_numpy(np.ascontiguousarray(verts)), torch.from_numpy(np.ascontiguousarray(faces))
