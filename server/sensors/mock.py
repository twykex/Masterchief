"""Simulated telemetry for development. One full nominal -> warning ->
critical -> recovery sweep every ~2 minutes so the reactive visuals
(shield drain, accent shift, alert banners) can be exercised without
a hot GPU or admin rights."""

import math
import random

CYCLE_SECONDS = 120.0


class MockProvider:
    name = "mock"

    def __init__(self, thresholds: dict):
        self._t = random.uniform(0, CYCLE_SECONDS)
        self._th = thresholds
        self.cpu_name = "SIMULATED CPU (16-CORE)"
        self.gpu_name = "SIMULATED GPU"
        self.cores = 16

    def init(self) -> bool:
        return True

    def read(self, snap: dict, sources: dict) -> None:
        self._t += 1.0
        # 0..1..0 over the cycle: ramps up to critical, then back down
        phase = (1 - math.cos(2 * math.pi * self._t / CYCLE_SECONDS)) / 2
        jitter = lambda amp: random.uniform(-amp, amp)

        crit_cpu = self._th.get("cpu_crit_c", 95)
        crit_gpu = self._th.get("gpu_crit_c", 90)

        cpu_load = min(100.0, 8 + 90 * phase + jitter(4))
        gpu_load = min(100.0, 4 + 95 * phase + jitter(3))
        per_core = [
            round(max(0.0, min(100.0, cpu_load + 25 * math.sin(self._t / 7 + i * 1.7) + jitter(6))), 1)
            for i in range(self.cores)
        ]

        snap["cpu"] = {
            "load": round(cpu_load, 1),
            "per_core": per_core,
            "temp": round(42 + (crit_cpu + 3 - 42) * phase + jitter(1), 1),
            "power": round(25 + 180 * phase + jitter(5), 1),
        }
        snap["gpu"] = {
            "load": round(gpu_load),
            "temp": round(38 + (crit_gpu + 3 - 38) * phase + jitter(1)),
            "hotspot": round(48 + (crit_gpu + 14 - 48) * phase + jitter(1)),
            "vram_used": round(2048 + 12000 * phase + jitter(200)),
            "vram_total": 16384,
            "power": round(30 + 380 * phase + jitter(8), 1),
            "fan": round(min(100, 20 + 75 * phase + jitter(2))),
        }
        snap["ram"] = {
            "percent": round(30 + 45 * phase + jitter(2), 1),
            "used_gb": round((30 + 45 * phase) * 0.32, 1),
            "total_gb": 32.0,
        }
        snap["net"] = {
            "up_bps": max(0.0, 40_000 + 2_000_000 * phase * abs(math.sin(self._t / 9)) + jitter(20_000)),
            "down_bps": max(0.0, 300_000 + 60_000_000 * phase * abs(math.sin(self._t / 5)) + jitter(100_000)),
        }
        snap["disk"] = {
            "read_bps": max(0.0, 15_000_000 * phase * abs(math.sin(self._t / 11))),
            "write_bps": max(0.0, 9_000_000 * phase * abs(math.sin(self._t / 6 + 2))),
            "usage_percent": 68.0,
        }
        for key in ("cpu_load", "cpu_temp", "gpu", "ram", "net", "disk"):
            sources[key] = self.name
