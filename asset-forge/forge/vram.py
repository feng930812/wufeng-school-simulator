"""Peak VRAM measurement.

torch.cuda.max_memory_allocated only sees the PyTorch caching allocator; onnxruntime,
custom CUDA kernels and the CUDA context itself are invisible to it. So we also sample
this process's usage through NVML in a background thread. Under WDDM, NVML per-process
numbers are often unavailable, in which case we fall back to device-wide used memory
minus the baseline taken before the job (other apps' usage is then included as noise).
"""
from __future__ import annotations

import os
import threading
import time


class PeakVRAM:
    def __init__(self, interval: float = 0.05):
        self.interval = interval
        self.peak_proc = 0
        self.peak_dev_delta = 0
        self._stop = threading.Event()
        self._nvml = None

    def __enter__(self):
        # NVML baseline first: before this process creates its CUDA context
        try:
            import pynvml

            pynvml.nvmlInit()
            self._nvml = pynvml
            self._h = pynvml.nvmlDeviceGetHandleByIndex(0)
            self._base = pynvml.nvmlDeviceGetMemoryInfo(self._h).used
        except Exception:
            self._nvml = None
        import torch

        torch.cuda.reset_peak_memory_stats()
        self._t = threading.Thread(target=self._loop, daemon=True)
        self._t.start()
        return self

    def _sample(self):
        nv = self._nvml
        if nv is None:
            return
        pid = os.getpid()
        try:
            for p in nv.nvmlDeviceGetComputeRunningProcesses(self._h):
                if p.pid == pid and p.usedGpuMemory:
                    self.peak_proc = max(self.peak_proc, p.usedGpuMemory)
        except Exception:
            pass
        used = nv.nvmlDeviceGetMemoryInfo(self._h).used
        self.peak_dev_delta = max(self.peak_dev_delta, used - self._base)

    def _loop(self):
        while not self._stop.is_set():
            self._sample()
            time.sleep(self.interval)

    def __exit__(self, *exc):
        import torch

        self._stop.set()
        self._t.join()
        self._sample()
        self.torch_peak = torch.cuda.max_memory_allocated()
        self.torch_reserved_peak = torch.cuda.max_memory_reserved()

    def report(self) -> dict:
        mb = lambda b: round(b / 2**20)
        return {
            "torch_alloc_peak_mb": mb(self.torch_peak),
            "torch_reserved_peak_mb": mb(self.torch_reserved_peak),
            "nvml_process_peak_mb": mb(self.peak_proc) if self.peak_proc else None,
            "nvml_device_delta_peak_mb": mb(self.peak_dev_delta),
        }
