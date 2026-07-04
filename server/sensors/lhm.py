"""LibreHardwareMonitor via the `HardwareMonitor` package (pythonnet wrapper
over LibreHardwareMonitorLib.dll). The only reliable source of real CPU
temperature on Windows. Requires an elevated (admin) process; init simply
fails otherwise and the ladder degrades to psutil/NVML.

Sensor references are resolved once at init and re-read each tick after
computer.Update() — walking the tree every second is wasteful."""


def _sensor_str(value) -> str:
    return str(value) if value is not None else ""


class LhmProvider:
    name = "lhm"

    # snapshot field -> (hardware kind, sensor type, ordered name preferences)
    _WANTED = {
        "cpu_temp": ("cpu", "Temperature", ["Core (Tctl/Tdie)", "CPU Package", "Core Average", "Core Max"]),
        "cpu_power": ("cpu", "Power", ["Package", "CPU Package"]),
        "gpu_temp": ("gpu", "Temperature", ["GPU Core"]),
        "gpu_hotspot": ("gpu", "Temperature", ["GPU Hot Spot"]),
        "gpu_load": ("gpu", "Load", ["GPU Core"]),
        "gpu_fan": ("gpu", "Control", ["GPU Fan"]),
        "gpu_power": ("gpu", "Power", ["GPU Package", "GPU Power"]),
    }

    def __init__(self):
        self._computer = None
        self._refs = {}  # snapshot field -> ISensor
        self.cpu_name = None
        self.gpu_name = None

    def init(self) -> bool:
        try:
            from HardwareMonitor.Util import OpenComputer
        except Exception:
            return False
        try:
            self._computer = OpenComputer(cpu=True, gpu=True, motherboard=True)
            self._computer.Update()
        except Exception:
            return False

        hardware = []

        def collect(hw):
            hardware.append(hw)
            for sub in hw.SubHardware:
                collect(sub)

        try:
            for hw in self._computer.Hardware:
                collect(hw)
        except Exception:
            return False

        def kind_of(hw) -> str:
            t = _sensor_str(hw.HardwareType).lower()
            if "cpu" in t:
                return "cpu"
            if "gpu" in t:
                return "gpu"
            return "other"

        for hw in hardware:
            kind = kind_of(hw)
            if kind == "cpu" and self.cpu_name is None:
                self.cpu_name = _sensor_str(hw.Name)
            if kind == "gpu" and self.gpu_name is None:
                self.gpu_name = _sensor_str(hw.Name)

        for field, (want_kind, want_type, name_prefs) in self._WANTED.items():
            best = None
            best_rank = len(name_prefs)
            for hw in hardware:
                if kind_of(hw) != want_kind:
                    continue
                try:
                    for sensor in hw.Sensors:
                        if _sensor_str(sensor.SensorType) != want_type:
                            continue
                        sensor_name = _sensor_str(sensor.Name)
                        for rank, pref in enumerate(name_prefs):
                            if pref.lower() == sensor_name.lower() and rank < best_rank:
                                best, best_rank = sensor, rank
                except Exception:
                    continue
            if best is not None:
                self._refs[field] = best
        return bool(self._refs)

    def read(self, snap: dict, sources: dict) -> None:
        try:
            self._computer.Update()
        except Exception:
            return
        mapping = {
            "cpu_temp": ("cpu", "temp"),
            "cpu_power": ("cpu", "power"),
            "gpu_temp": ("gpu", "temp"),
            "gpu_hotspot": ("gpu", "hotspot"),
            "gpu_load": ("gpu", "load"),
            "gpu_fan": ("gpu", "fan"),
            "gpu_power": ("gpu", "power"),
        }
        for field, sensor in self._refs.items():
            try:
                value = sensor.Value
            except Exception:
                continue
            if value is None:
                continue
            value = float(value)
            # 0.0 temps/power mean the sensor is present but unreadable
            # (non-admin / missing PawnIO driver) — report missing, not zero
            if value <= 0 and ("temp" in field or "hotspot" in field or "power" in field):
                continue
            section, key = mapping[field]
            snap[section][key] = round(value, 1)
            sources[field] = self.name

    def close(self) -> None:
        try:
            self._computer.Close()
        except Exception:
            pass
