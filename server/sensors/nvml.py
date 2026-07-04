"""NVIDIA GPU telemetry via NVML (nvidia-ml-py). Preferred source for VRAM;
also supplies util/temp/power/fan when LibreHardwareMonitor is unavailable."""


class NvmlProvider:
    name = "nvml"

    def __init__(self):
        self._nv = None
        self._handle = None
        self.gpu_name = None

    def init(self) -> bool:
        try:
            import pynvml
        except ImportError:
            return False
        try:
            pynvml.nvmlInit()
            self._handle = pynvml.nvmlDeviceGetHandleByIndex(0)
            name = pynvml.nvmlDeviceGetName(self._handle)
            self.gpu_name = name.decode() if isinstance(name, bytes) else name
            self._nv = pynvml
            return True
        except Exception:
            return False

    def read(self, snap: dict, sources: dict) -> None:
        nv, h = self._nv, self._handle
        try:
            util = nv.nvmlDeviceGetUtilizationRates(h)
            snap["gpu"]["load"] = util.gpu
            sources["gpu_load"] = self.name
        except Exception:
            pass
        try:
            snap["gpu"]["temp"] = nv.nvmlDeviceGetTemperature(h, nv.NVML_TEMPERATURE_GPU)
            sources["gpu_temp"] = self.name
        except Exception:
            pass
        try:
            mem = nv.nvmlDeviceGetMemoryInfo(h)
            snap["gpu"]["vram_used"] = round(mem.used / 2**20)
            snap["gpu"]["vram_total"] = round(mem.total / 2**20)
            sources["gpu_vram"] = self.name
        except Exception:
            pass
        try:
            snap["gpu"]["power"] = round(nv.nvmlDeviceGetPowerUsage(h) / 1000.0, 1)
            sources["gpu_power"] = self.name
        except Exception:
            pass
        try:
            snap["gpu"]["fan"] = nv.nvmlDeviceGetFanSpeed(h)
            sources["gpu_fan"] = self.name
        except Exception:
            pass
