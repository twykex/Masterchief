"""SensorService: initializes the provider ladder (psutil -> nvml -> lhm,
or mock when forced) and runs a 1 Hz polling thread that publishes full
snapshots to the hub."""

import platform
import threading

import psutil

from ..snapshot import new_snapshot
from .lhm import LhmProvider
from .mock import MockProvider
from .nvml import NvmlProvider
from .psutil_src import PsutilProvider


class SensorService:
    def __init__(self, config: dict, hub):
        self._config = config
        self._hub = hub
        self._interval = float(config["sensors"]["interval_seconds"])
        self._force_mock = bool(config["sensors"]["force_mock"])
        self._stop = threading.Event()
        self._thread = None
        self._providers = []
        self._mock = MockProvider(config["thresholds"])
        self.tier = "simulated"
        self.cpu_name = None
        self.gpu_name = None
        self.cores = None
        self.ram_total_gb = None

    def start(self) -> None:
        if self._force_mock:
            self._mock.init()
            self._providers = [self._mock]
            self.tier = "simulated"
            self.cpu_name = self._mock.cpu_name
            self.gpu_name = self._mock.gpu_name
            self.cores = self._mock.cores
            self.ram_total_gb = 32.0
            print("[sensors] MOCK mode: simulated telemetry (2-minute nominal->critical sweep)")
        else:
            self._init_real_providers()
        self._thread = threading.Thread(target=self._run, name="sensor-poll", daemon=True)
        self._thread.start()

    def _init_real_providers(self) -> None:
        ladder = []
        ps = PsutilProvider()
        if ps.init():
            ladder.append(ps)
        nv = NvmlProvider()
        if nv.init():
            ladder.append(nv)
            self.gpu_name = nv.gpu_name
            print(f"[sensors] NVML online: {nv.gpu_name}")
        else:
            print("[sensors] NVML unavailable (no NVIDIA GPU or driver)")
        lhm = LhmProvider()
        if platform.system() == "Windows" and lhm.init():
            ladder.append(lhm)
            self.cpu_name = lhm.cpu_name or self.cpu_name
            self.gpu_name = lhm.gpu_name or self.gpu_name
            print(f"[sensors] LibreHardwareMonitor online ({len(lhm._refs)} sensors mapped)")
            # "full" requires an actually-readable CPU temp — a mapped sensor
            # that reads 0 (non-admin / missing PawnIO) doesn't count
            probe = {"cpu": {}, "gpu": {}}
            lhm.read(probe, {})
            if probe["cpu"].get("temp"):
                self.tier = "full"
            else:
                self.tier = "partial"
                print("[sensors] CPU temp not readable — run elevated and install PawnIO for full telemetry")
        else:
            print("[sensors] LibreHardwareMonitor unavailable (needs Windows + admin + `HardwareMonitor` package)")
            self.tier = "partial"
        self._providers = ladder
        self.cpu_name = self.cpu_name or platform.processor() or "CPU"
        self.cores = psutil.cpu_count(logical=True)
        self.ram_total_gb = round(psutil.virtual_memory().total / 2**30, 1)

    def _run(self) -> None:
        while not self._stop.wait(self._interval):
            snap = new_snapshot()
            sources = {}
            for provider in self._providers:
                try:
                    provider.read(snap, sources)
                except Exception as exc:
                    print(f"[sensors] {provider.name} read failed: {exc}")
            snap["sources"] = sources
            snap["tier"] = self.tier
            self._hub.publish_stats(snap)

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3)
        for provider in self._providers:
            close = getattr(provider, "close", None)
            if close:
                close()
