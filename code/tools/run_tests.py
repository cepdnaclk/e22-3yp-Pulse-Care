"""Run Pulse Care automated tests available in the current environment.

Stage 1 scope:
- Python unit tests under code/tests/firmware_tests/
- Host-side C++17 unit tests under code/firmware/esp32/tests/
  (uses g++ if working, otherwise falls back to MSVC cl.exe / vcvars64.bat on Windows).
"""

from __future__ import annotations

from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

CODE_DIR = Path(__file__).resolve().parents[1]


def run_python_tests() -> int:
    print("=== Running Python simulator/firmware tests ===", flush=True)
    cmd = [
        sys.executable,
        "-m",
        "unittest",
        "discover",
        "-s",
        str(CODE_DIR / "tests" / "firmware_tests"),
        "-v",
    ]
    return subprocess.run(cmd, check=False).returncode


def _cpp_paths() -> tuple[list[Path], list[Path]]:
    esp32_dir = CODE_DIR / "firmware" / "esp32"
    components = esp32_dir / "components"
    include_dirs = [
        components / "data_acquisition" / "include",
        components / "ad8232" / "include",
        components / "mpu6050" / "include",
    ]
    sources = [
        components / "data_acquisition" / "src" / "data_acquisition.cpp",
        components / "ad8232" / "src" / "ad8232_driver.cpp",
        components / "ad8232" / "src" / "ad8232_sim.cpp",
        components / "mpu6050" / "src" / "mpu6050_driver.cpp",
        components / "mpu6050" / "src" / "mpu6050_sim.cpp",
        esp32_dir / "tests" / "test_stage1.cpp",
    ]
    return include_dirs, sources


def _try_gpp(include_dirs: list[Path], sources: list[Path]) -> int | None:
    gpp = shutil.which("g++")
    if not gpp:
        return None

    with tempfile.TemporaryDirectory() as tmp:
        exe_name = "test_stage1.exe" if sys.platform.startswith("win") else "test_stage1"
        exe_path = Path(tmp) / exe_name
        compile_cmd = [
            gpp,
            "-std=c++17",
            "-Wall",
            "-Wextra",
            "-Werror",
            *[f"-I{inc}" for inc in include_dirs],
            *[str(src) for src in sources],
            "-o",
            str(exe_path),
        ]
        try:
            res = subprocess.run(compile_cmd, check=False)
        except OSError as exc:
            print(f"WARN: g++ failed to launch ({exc}); trying fallback compiler.", flush=True)
            return None
        if res.returncode != 0:
            return res.returncode
        return subprocess.run([str(exe_path)], check=False).returncode


def _find_vcvars64() -> Path | None:
    if not sys.platform.startswith("win"):
        return None
    roots = [
        Path(r"C:\Program Files\Microsoft Visual Studio"),
        Path(r"C:\Program Files (x86)\Microsoft Visual Studio"),
    ]
    for root in roots:
        if not root.exists():
            continue
        matches = sorted(
            root.glob("*/*/VC/Auxiliary/Build/vcvars64.bat"),
            reverse=True,
        )
        if matches:
            return matches[0]
    return None


def _try_msvc(include_dirs: list[Path], sources: list[Path]) -> int | None:
    if not sys.platform.startswith("win"):
        return None

    cl_in_path = shutil.which("cl")
    vcvars = None if cl_in_path else _find_vcvars64()
    if not cl_in_path and vcvars is None:
        return None

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        exe_path = tmp_path / "test_stage1.exe"
        obj_dir = str(tmp_path) + "\\\\"
        inc_flags = " ".join(f'/I "{inc}"' for inc in include_dirs)
        src_flags = " ".join(f'"{src}"' for src in sources)
        bat_lines = ["@echo off"]
        if vcvars is not None:
            bat_lines.append(f'call "{vcvars}" >nul || exit /b 1')
        bat_lines.append(
            f'cl /nologo /std:c++17 /W4 /WX /EHsc {inc_flags} {src_flags} '
            f'/Fo"{obj_dir}" /Fe:"{exe_path}" || exit /b 1'
        )
        bat_lines.append(f'"{exe_path}" || exit /b 1')
        bat_path = tmp_path / "run_msvc_tests.bat"
        bat_path.write_text("\r\n".join(bat_lines) + "\r\n", encoding="utf-8")
        return subprocess.run(["cmd.exe", "/d", "/c", str(bat_path)], check=False).returncode


def run_cpp_host_tests() -> int:
    print("=== Compiling and running C++ host-side unit tests ===", flush=True)
    include_dirs, sources = _cpp_paths()

    gpp_rc = _try_gpp(include_dirs, sources)
    if gpp_rc is not None:
        return gpp_rc

    msvc_rc = _try_msvc(include_dirs, sources)
    if msvc_rc is not None:
        return msvc_rc

    print("=== SKIP: No working C++17 host compiler found ===", flush=True)
    return 0


def main() -> int:
    py_rc = run_python_tests()
    cpp_rc = run_cpp_host_tests()
    return 0 if (py_rc == 0 and cpp_rc == 0) else 1


if __name__ == "__main__":
    raise SystemExit(main())
