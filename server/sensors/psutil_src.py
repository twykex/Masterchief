"""Baseline cross-platform sensors via psutil: per-core CPU load, RAM,
network/disk byte rates (computed as deltas between ticks)."""

import platform
import time

import psutil


class PsutilProvider:
    name = "psutil"

    def __init__(self):
        self._last_net = None
        self._last_disk = None
        self._last_t = None
        self._disk_root = "C:\\" if platform.system() == "Windows" else "/"

    def init(self) -> bool:
        psutil.cpu_percent(interval=None, percpu=True)  # prime the counter
        return True

    def read(self, snap: dict, sources: dict) -> None:
        per_core = psutil.cpu_percent(interval=None, percpu=True)
        if per_core:
            snap["cpu"]["per_core"] = [round(c, 1) for c in per_core]
            snap["cpu"]["load"] = round(sum(per_core) / len(per_core), 1)
            sources["cpu_load"] = self.name

        vm = psutil.virtual_memory()
        snap["ram"] = {
            "percent": vm.percent,
            "used_gb": round((vm.total - vm.available) / 2**30, 1),
            "total_gb": round(vm.total / 2**30, 1),
        }
        sources["ram"] = self.name

        now = time.monotonic()
        net = psutil.net_io_counters()
        disk = psutil.disk_io_counters()
        if self._last_t is not None:
            dt = max(now - self._last_t, 1e-3)
            if net and self._last_net:
                snap["net"]["up_bps"] = max(0.0, (net.bytes_sent - self._last_net.bytes_sent) / dt)
                snap["net"]["down_bps"] = max(0.0, (net.bytes_recv - self._last_net.bytes_recv) / dt)
                sources["net"] = self.name
            if disk and self._last_disk:
                snap["disk"]["read_bps"] = max(0.0, (disk.read_bytes - self._last_disk.read_bytes) / dt)
                snap["disk"]["write_bps"] = max(0.0, (disk.write_bytes - self._last_disk.write_bytes) / dt)
                sources["disk"] = self.name
        self._last_net, self._last_disk, self._last_t = net, disk, now

        try:
            snap["disk"]["usage_percent"] = psutil.disk_usage(self._disk_root).percent
        except OSError:
            pass
