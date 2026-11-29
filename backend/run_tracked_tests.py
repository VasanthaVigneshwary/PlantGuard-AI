"""Run unittest modules that are tracked by Git, ignoring local scratch scripts."""

from __future__ import annotations

import importlib.util
import subprocess
import sys
import unittest
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = PROJECT_ROOT / "backend"


def tracked_test_paths() -> list[Path]:
    result = subprocess.run(
        ["git", "ls-files", "-z", "--", "backend"],
        cwd=PROJECT_ROOT,
        check=True,
        capture_output=True,
    )
    relative_paths = result.stdout.decode("utf-8").split("\0")
    return sorted(
        PROJECT_ROOT / relative
        for relative in relative_paths
        if relative
        and Path(relative).name.startswith("test_")
        and Path(relative).suffix == ".py"
    )


def load_tracked_suite(paths: list[Path]) -> unittest.TestSuite:
    sys.path.insert(0, str(BACKEND_ROOT))
    loader = unittest.TestLoader()
    suite = unittest.TestSuite()

    for index, path in enumerate(paths):
        relative_name = path.relative_to(PROJECT_ROOT).with_suffix("").as_posix()
        module_name = f"plant_guard_tracked_test_{index}_{relative_name.replace('/', '_')}"
        spec = importlib.util.spec_from_file_location(module_name, path)
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Could not load test module: {path}")
        module = importlib.util.module_from_spec(spec)
        sys.modules[module_name] = module
        spec.loader.exec_module(module)
        suite.addTests(loader.loadTestsFromModule(module))
    return suite


def main() -> int:
    paths = tracked_test_paths()
    suite = load_tracked_suite(paths)
    print(
        f"Running {suite.countTestCases()} tests from {len(paths)} tracked modules.",
        flush=True,
    )
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
