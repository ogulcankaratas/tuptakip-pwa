#!/usr/bin/env python3
"""
Register (or enable) an iOS test device UDID in App Store Connect and ensure
any stale IOS_APP_ADHOC provisioning profile for app.tuptakip.ios that does
not include this device is removed so codemagic-cli-tools regenerates a fresh
Ad Hoc profile containing the device.
"""

import json
import os
import re
import sys
import time
from pathlib import Path

import jwt
import requests

API_HOST = "https://api.appstoreconnect.apple.com"
BASE = f"{API_HOST}/v1"


def normalize_udid(raw: str) -> str:
    cleaned = re.sub(r"\s+", "", raw or "")
    if re.fullmatch(r"[0-9a-fA-F]{24}", cleaned):
        return f"{cleaned[:8].upper()}-{cleaned[8:].upper()}"
    if re.fullmatch(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{16}", cleaned):
        return cleaned.upper()
    return cleaned


def mask_udid(udid: str) -> str:
    if len(udid) <= 6:
        return "****"
    return f"****{udid[-4:]}"


def make_client(key_id: str, issuer_id: str, private_key: str):
    now = int(time.time())
    token = jwt.encode(
        {"iss": issuer_id, "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
        private_key,
        algorithm="ES256",
        headers={"kid": key_id, "typ": "JWT"},
    )
    if isinstance(token, bytes):
        token = token.decode("utf-8")

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    def asc(method: str, path: str, payload=None, allow_error: bool = False):
        url = f"{API_HOST}{path}" if path.startswith(("/v1/", "/v2/")) else f"{BASE}{path}"
        resp = requests.request(method, url, headers=headers, json=payload, timeout=30)
        body = None
        if resp.text:
            try:
                body = resp.json()
            except Exception:
                body = resp.text
        if resp.status_code >= 400 and not allow_error:
            print(f"ERROR {method} {path} -> HTTP {resp.status_code}", file=sys.stderr)
            print(
                json.dumps(body, indent=2, ensure_ascii=False)
                if isinstance(body, (dict, list))
                else str(body),
                file=sys.stderr,
            )
            sys.exit(1)
        return resp.status_code, body

    return asc


def main() -> int:
    key_id = os.environ.get("CLEAN_KEY_ID", "").strip()
    issuer_id = os.environ.get("CLEAN_ISSUER_ID", "").strip()
    key_file = os.environ.get("KEY_FILE", "").strip()
    raw_udid = os.environ.get("CLEAN_DEVICE_UDID", "").strip()
    device_name = os.environ.get("DEVICE_NAME", "TupTakip iPhone").strip() or "TupTakip iPhone"
    bundle_id = os.environ.get("BUNDLE_ID", "app.tuptakip.ios").strip() or "app.tuptakip.ios"

    if not (key_id and issuer_id and key_file and raw_udid):
        print("ERROR: Missing CLEAN_KEY_ID, CLEAN_ISSUER_ID, KEY_FILE, or CLEAN_DEVICE_UDID.", file=sys.stderr)
        return 1

    udid = normalize_udid(raw_udid)
    masked = mask_udid(udid)
    private_key = Path(key_file).read_text(encoding="utf-8")
    asc = make_client(key_id, issuer_id, private_key)

    # 1. Find or register device
    _, existing_res = asc("GET", f"/devices?filter[udid]={udid}&limit=10")
    devices = existing_res.get("data", []) if isinstance(existing_res, dict) else []

    if not devices:
        _, all_res = asc("GET", "/devices?filter[platform]=IOS&limit=200")
        for d in (all_res or {}).get("data", []):
            d_udid = normalize_udid(d.get("attributes", {}).get("udid", ""))
            if d_udid.lower() == udid.lower():
                devices = [d]
                break

    if devices:
        dev = devices[0]
        dev_id = dev["id"]
        attrs = dev.get("attributes", {})
        status = attrs.get("status")
        print(
            f"[1] Device already registered: id={dev_id}, udid={masked}, "
            f"name={attrs.get('name')}, model={attrs.get('model')}, status={status}"
        )
        if status != "ENABLED":
            st, _ = asc(
                "PATCH",
                f"/devices/{dev_id}",
                {
                    "data": {
                        "type": "devices",
                        "id": dev_id,
                        "attributes": {"status": "ENABLED", "name": attrs.get("name") or device_name},
                    }
                },
            )
            print(f"[1a] Re-enabled device id={dev_id} -> HTTP {st}")
    else:
        st, created = asc(
            "POST",
            "/devices",
            {
                "data": {
                    "type": "devices",
                    "attributes": {
                        "name": device_name,
                        "platform": "IOS",
                        "udid": udid,
                    },
                }
            },
        )
        dev = created["data"]
        dev_id = dev["id"]
        attrs = dev.get("attributes", {})
        print(
            f"[1] Registered new iOS device -> HTTP {st}: id={dev_id}, udid={masked}, "
            f"name={attrs.get('name')}, model={attrs.get('model')}, status={attrs.get('status')}"
        )

    # 2. Ensure stale IOS_APP_ADHOC profiles missing this device are deleted
    _, bids_res = asc("GET", f"/bundleIds?filter[identifier]={bundle_id}&limit=20")
    bid_match = next(
        (b for b in (bids_res or {}).get("data", []) if b.get("attributes", {}).get("identifier") == bundle_id),
        None,
    )
    if not bid_match:
        print(f"[2] Bundle ID '{bundle_id}' not found yet; fetch-signing-files will handle it.")
        return 0

    bid_id = bid_match["id"]
    _, profs_res = asc("GET", "/profiles?filter[profileType]=IOS_APP_ADHOC&include=bundleId&limit=100")
    matching_profiles = [
        p
        for p in (profs_res or {}).get("data", [])
        if (p.get("relationships", {}).get("bundleId", {}).get("data") or {}).get("id") == bid_id
    ]
    print(f"[2] Found {len(matching_profiles)} IOS_APP_ADHOC profile(s) for {bundle_id}")

    for prof in matching_profiles:
        pid = prof["id"]
        pattrs = prof.get("attributes", {})
        pstate = pattrs.get("profileState")
        pname = pattrs.get("name")
        _, pdevs_res = asc("GET", f"/profiles/{pid}/devices?limit=200")
        p_dev_ids = {d["id"] for d in (pdevs_res or {}).get("data", [])}
        if pstate == "ACTIVE" and dev_id in p_dev_ids:
            print(f"[2a] Profile '{pname}' (id={pid}) is ACTIVE and already includes target device ({len(p_dev_ids)} device(s)).")
        else:
            st_del, _ = asc("DELETE", f"/profiles/{pid}")
            print(
                f"[2a] Deleted stale/incomplete Ad Hoc profile '{pname}' (id={pid}, state={pstate}, "
                f"hasTarget={dev_id in p_dev_ids}) -> HTTP {st_del}"
            )

    return 0


if __name__ == "__main__":
    sys.exit(main())
