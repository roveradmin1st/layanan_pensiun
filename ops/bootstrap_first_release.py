#!/usr/bin/env python3
"""
Bootstrap First Production Release — Layanan Pensiunan
Used ONLY on a freshly provisioned DR/migration server when /srv/layanan-pensiunan/current
does not exist yet and no PM2 instance is running.
Reuses server_release.py's exact verification, permissions, backup, and receipt pipeline,
so subsequent routine updates work seamlessly via `lp-release plan` and `lp-release apply`.
"""
from __future__ import annotations

import argparse
import fcntl
import json
import os
from pathlib import Path
import shutil
import sys
import tarfile
import time
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))
import server_release as sr  # noqa: E402


def bootstrap_initial_release(
    archive_path: Path,
    commit_sha: str,
    base: Path = sr.BASE_DIR,
    runtime_env_path: Path = sr.RUNTIME_ENV,
) -> dict:
    sr.require_root()
    current_path = base / "current"
    if current_path.is_symlink() or current_path.exists():
        raise RuntimeError(
            "BOOTSTRAP_ABORTED: /srv/layanan-pensiunan/current already exists. Use `lp-release apply` for routine updates."
        )

    app_user = sr.get_app_user(base)
    if sr.get_pm2_process_info(app_user) is not None or sr.get_listening_addresses(sr.DEFAULT_PORT):
        raise RuntimeError(
            "BOOTSTRAP_ABORTED: Existing PM2 process or port 4000 listener detected. Use `lp-release status` to inspect."
        )

    manifest = sr.inspect_archive(archive_path)
    pkg_commit = manifest["commit"]
    if commit_sha and pkg_commit != commit_sha:
        raise ValueError(f"INVALID_ARTIFACT: Archive commit {pkg_commit} != requested {commit_sha}")

    sys_node = sr.get_system_node_version()
    pkg_node = str(manifest.get("node_version", "")).strip().removeprefix("v")
    if sys_node != pkg_node:
        raise ValueError(f"RUNTIME_MISMATCH: System Node {sys_node} != package Node {pkg_node}")

    runtime_vars = sr.load_runtime_env(runtime_env_path, app_user, check_permissions=True)
    app_env = sr.build_app_env(runtime_vars, app_user)

    live_db = base / "shared/data/enterprise.sqlite"
    if not live_db.is_file() or not sr.check_sqlite_quick(live_db):
        raise RuntimeError(f"DATABASE_INVALID: Missing or unhealthy production database at {live_db}")

    # Create verified pre-activation SQLite backup
    sr.execute_backup_safely(base)

    deploy_lock = (base / ".deploy.lock").open("a")
    ops_lock = (base / ".ops.lock").open("a")
    try:
        fcntl.flock(deploy_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(ops_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError as exc:
        deploy_lock.close()
        ops_lock.close()
        raise RuntimeError("Locks busy during initial bootstrap.") from exc

    try:
        backup_meta = sr.verify_backup_record(base)
        releases_dir = base / "releases"
        releases_dir.mkdir(mode=0o750, parents=True, exist_ok=True)
        sr.set_owner(releases_dir, 0, app_user.pw_gid)

        staging_dir = releases_dir / f"staging-{pkg_commit}-{uuid.uuid4().hex[:8]}"
        staging_dir.mkdir(mode=0o750, parents=True, exist_ok=False)
        sr.set_owner(staging_dir, 0, app_user.pw_gid)

        with tarfile.open(archive_path, "r:gz") as tar:
            for member in tar.getmembers():
                norm = member.name.replace("\\", "/")
                while norm.startswith("./"):
                    norm = norm[2:]
                norm = norm.lstrip("/")
                if not norm:
                    continue
                dest_path = (staging_dir / norm).resolve()
                if not dest_path.is_relative_to(staging_dir.resolve()):
                    raise ValueError(f"INVALID_ARTIFACT: Member escapes staging directory: {member.name}")
                if member.isdir():
                    dest_path.mkdir(mode=0o750, parents=True, exist_ok=True)
                    sr.set_owner(dest_path, 0, app_user.pw_gid)
                elif member.isreg():
                    dest_path.parent.mkdir(mode=0o750, parents=True, exist_ok=True)
                    sr.set_owner(dest_path.parent, 0, app_user.pw_gid)
                    with dest_path.open("wb") as out_f:
                        src_f = tar.extractfile(member)
                        if src_f:
                            shutil.copyfileobj(src_f, out_f)
                        out_f.flush()
                        os.fsync(out_f.fileno())
                    dest_path.chmod(0o750 if (member.mode & 0o111) else 0o640)
                    sr.set_owner(dest_path, 0, app_user.pw_gid)

        for rel_file, meta in manifest.get("files", {}).items():
            fpath = staging_dir / rel_file
            if not fpath.is_file() or fpath.is_symlink() or sr.sha256_file(fpath) != meta["sha256"]:
                raise ValueError(f"INVALID_ARTIFACT: Verification failed for {rel_file}")

        backend_data = staging_dir / "backend/data"
        if os.path.lexists(backend_data):
            raise RuntimeError("INVALID_ARTIFACT: Extracted release must not contain backend/data.")
        backend_data.symlink_to(base / "shared/data")

        final_release_dir = releases_dir / f"layanan-pensiunan-{pkg_commit}-production"
        if final_release_dir.exists():
            sr.safe_cleanup_release_dir(final_release_dir)
        os.rename(staging_dir, final_release_dir)
        sr.sync_dir(releases_dir)

        sr.start_pm2_release(final_release_dir, base, app_user, runtime_vars, app_env)
        proc_info = sr.wait_and_verify_release(final_release_dir, base, app_user, app_env)
        sr.point_current_symlink(base, final_release_dir)
        sr.save_and_verify_pm2(final_release_dir, base, app_user, app_env)

        op_id = f"op-bootstrap-{int(time.time())}-{uuid.uuid4().hex[:8]}"
        receipt = {
            "operation_id": op_id,
            "status": "active_verified",
            "controller_version": sr.CONTROLLER_VERSION,
            "target_commit": pkg_commit,
            "previous_commit": None,
            "previous_release": None,
            "timestamp_utc": sr.now_iso_utc(),
            "timestamp_wib": sr.now_wib_str(),
            "release_dir": str(final_release_dir),
            "current_target": str(final_release_dir),
            "pid": proc_info.get("pid"),
            "pm2_cwd": proc_info.get("cwd"),
            "database_path": str(live_db),
            "backup_ref": backup_meta.get("backup"),
            "checks": {
                "frontend_200": True,
                "api_anonymous_401": True,
                "quick_role_403": True,
                "pm2_saved": True,
                "alignment": "aligned",
            },
        }
        sr.write_receipt(base, app_user, receipt)
        return receipt
    finally:
        deploy_lock.close()
        ops_lock.close()


def main():
    parser = argparse.ArgumentParser(description="Bootstrap initial production release on a fresh server")
    parser.add_argument("--archive", required=True, help="Path to release-<sha>.tar.gz")
    parser.add_argument("--commit", required=True, help="Full 40-char commit SHA")
    args = parser.parse_args()
    receipt = bootstrap_initial_release(Path(args.archive).resolve(), args.commit)
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
