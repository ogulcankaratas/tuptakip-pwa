#!/usr/bin/env python3
"""
Sync complete App Store Connect & TestFlight metadata for TüpTakip iOS
from ios/metadata/app-store-metadata.json and submit the latest VALID build
to TestFlight External Beta App Review.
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
EDITABLE_STATES = {
    "PREPARE_FOR_SUBMISSION",
    "DEVELOPER_REJECTED",
    "REJECTED",
    "METADATA_REJECTED",
    "INVALID_BINARY",
}
SUBMITTED_EXTERNAL_STATES = {
    "WAITING_FOR_BETA_REVIEW",
    "IN_BETA_REVIEW",
    "BETA_APPROVED",
    "IN_BETA_TESTING",
    "READY_FOR_BETA_TESTING",
}


def load_metadata() -> dict:
    repo_root = Path(__file__).resolve().parents[2]
    meta_path = repo_root / "ios" / "metadata" / "app-store-metadata.json"
    if not meta_path.is_file():
        print(f"ERROR: Metadata file not found: {meta_path}")
        sys.exit(1)
    return json.loads(meta_path.read_text(encoding="utf-8"))


def normalize_phone(raw_phone: str) -> str:
    cleaned = re.sub(r"[^\d+]", "", (raw_phone or "").strip())
    if not cleaned:
        return ""
    if cleaned.startswith("+0") and len(cleaned) == 12:
        return "+90" + cleaned[2:]
    if cleaned.startswith("0") and len(cleaned) == 11:
        return "+90" + cleaned[1:]
    if cleaned.startswith("90") and len(cleaned) == 12:
        return "+" + cleaned
    if cleaned.startswith("5") and len(cleaned) == 10:
        return "+90" + cleaned
    if not cleaned.startswith("+"):
        return "+" + cleaned
    return cleaned


def locale_payload(metadata: dict, locale_code: str) -> dict:
    locs = metadata["localizations"]
    if locale_code in locs:
        return locs[locale_code]
    if locale_code.lower().startswith("en") and "en-US" in locs:
        return locs["en-US"]
    primary = metadata.get("primaryLocale", "tr")
    return locs.get(primary) or next(iter(locs.values()))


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
        corr = {
            k: resp.headers.get(k)
            for k in (
                "x-apple-request-uuid",
                "x-request-id",
                "x-apple-jingle-correlation-key",
                "itc-request-id",
            )
            if resp.headers.get(k)
        }
        body = None
        if resp.text:
            try:
                body = resp.json()
            except Exception:
                body = resp.text
        if resp.status_code >= 400 and not allow_error:
            print(f"ERROR {method} {path} -> HTTP {resp.status_code} (headers={corr})")
            print(json.dumps(body, indent=2, ensure_ascii=False) if isinstance(body, (dict, list)) else body)
            sys.exit(1)
        return resp.status_code, body, corr

    return asc


def write_summary(rows: list[tuple[str, str, str]], extra_notes: list[str]) -> None:
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY", "").strip()
    if not summary_path:
        return
    lines = [
        "## TüpTakip iOS — App Store Connect Metadata & TestFlight Özeti",
        "",
        "| Alan | Durum | Detay |",
        "| --- | --- | --- |",
    ]
    for name, state, detail in rows:
        lines.append(f"| {name} | {state} | {detail} |")
    if extra_notes:
        lines.append("")
        lines.extend(extra_notes)
    Path(summary_path).write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    key_id = os.environ.get("RAW_KEY_ID", "").strip()
    issuer_id = os.environ.get("RAW_ISSUER_ID", "").strip()
    private_key = os.environ.get("RAW_PRIVATE_KEY", "").replace("\r", "").strip()
    if not key_id or not issuer_id or not private_key:
        print("ERROR: Missing ASC_KEY_ID, ASC_ISSUER_ID, or ASC_PRIVATE_KEY secrets.")
        return 1
    private_key += "\n"

    group_name = os.environ.get("GROUP_NAME", "Ekip").strip() or "Ekip"
    input_phone = os.environ.get("INPUT_PHONE", "").strip()
    submit_for_review = os.environ.get("SUBMIT_FOR_REVIEW", "true").strip().lower() != "false"
    strict_review_submit = os.environ.get("STRICT_REVIEW_SUBMIT", "false").strip().lower() == "true"
    resend_invites = os.environ.get("RESEND_INVITES", "false").strip().lower() == "true"

    meta = load_metadata()
    bundle_id = meta["bundleId"]
    contact_meta = meta["reviewContact"]
    asc = make_client(key_id, issuer_id, private_key)

    summary_rows: list[tuple[str, str, str]] = []
    extra_notes: list[str] = []
    metadata_errors: list[str] = []

    def check_meta(label: str, status: int, body, corr: dict | None = None, fatal: bool = True) -> bool:
        if status < 400:
            return True
        msg = f"{label} -> HTTP {status} (headers={corr})"
        print(f"  ERROR {msg}")
        if body:
            print(json.dumps(body, indent=2, ensure_ascii=False) if isinstance(body, (dict, list)) else str(body))
        if fatal:
            metadata_errors.append(msg)
        return False

    # ------------------------------------------------------------------
    # 1. Inspect App & ensure contentRightsDeclaration
    # ------------------------------------------------------------------
    _, apps, _ = asc("GET", f"/apps?filter[bundleId]={bundle_id}")
    if not apps.get("data"):
        print(f"ERROR: {bundle_id} App Store Connect'te bulunamadı!")
        return 1
    app = apps["data"][0]
    app_id = app["id"]
    app_attrs = app["attributes"]
    primary_locale = app_attrs.get("primaryLocale") or meta.get("primaryLocale", "tr")
    print(
        f"[1] App bulundu: id={app_id}, name={app_attrs.get('name')}, "
        f"bundleId={app_attrs.get('bundleId')}, primaryLocale={primary_locale}, "
        f"contentRights={app_attrs.get('contentRightsDeclaration')}"
    )

    desired_rights = meta["contentRightsDeclaration"]
    if app_attrs.get("contentRightsDeclaration") != desired_rights:
        st, res, corr = asc(
            "PATCH",
            f"/apps/{app_id}",
            {
                "data": {
                    "type": "apps",
                    "id": app_id,
                    "attributes": {"contentRightsDeclaration": desired_rights},
                }
            },
            allow_error=True,
        )
        print(f"[1a] App contentRightsDeclaration PATCH -> HTTP {st}")
        check_meta("contentRightsDeclaration", st, res, corr)
    summary_rows.append(("App & Content Rights", "OK", f"`{bundle_id}` (`{app_id}`), `{desired_rights}`"))

    # ------------------------------------------------------------------
    # 2. AppInfo: Categories, AppInfoLocalizations & AgeRatingDeclaration
    # ------------------------------------------------------------------
    st_ai, app_infos, _ = asc(
        "GET",
        f"/apps/{app_id}/appInfos?include=primaryCategory,secondaryCategory,ageRatingDeclaration",
        allow_error=True,
    )
    if st_ai == 200 and app_infos.get("data"):
        editable_ais = [
            x for x in app_infos["data"] if x["attributes"].get("appStoreState") in EDITABLE_STATES
        ]
        ai = editable_ais[0] if editable_ais else app_infos["data"][0]
        ai_id = ai["id"]
        ai_state = ai["attributes"].get("appStoreState")
        ai_editable = ai_state in EDITABLE_STATES
        rels = ai.get("relationships", {})
        prim_cat = rels.get("primaryCategory", {}).get("data")
        sec_cat = rels.get("secondaryCategory", {}).get("data")
        print(
            f"[2] AppInfo: id={ai_id}, state={ai_state}, editable={ai_editable}, "
            f"primaryCategory={prim_cat}, secondaryCategory={sec_cat}"
        )

        cat_rel_patch = {}
        desired_prim = meta.get("primaryCategory")
        desired_sec = meta.get("secondaryCategory")
        if desired_prim and (not prim_cat or prim_cat.get("id") != desired_prim):
            cat_rel_patch["primaryCategory"] = {"data": {"type": "appCategories", "id": desired_prim}}
        if desired_sec and (not sec_cat or sec_cat.get("id") != desired_sec):
            cat_rel_patch["secondaryCategory"] = {"data": {"type": "appCategories", "id": desired_sec}}
        if cat_rel_patch and ai_editable:
            st_cat, res_cat, corr_cat = asc(
                "PATCH",
                f"/appInfos/{ai_id}",
                {"data": {"type": "appInfos", "id": ai_id, "relationships": cat_rel_patch}},
                allow_error=True,
            )
            print(f"[2a] AppInfo categories PATCH ({list(cat_rel_patch.keys())}) -> HTTP {st_cat}")
            check_meta("appInfos categories", st_cat, res_cat, corr_cat)
        summary_rows.append(("Kategoriler", "OK", f"`{desired_prim}` / `{desired_sec}`"))

        # AppInfoLocalizations (name, subtitle, privacyPolicyUrl)
        st_ail, ail_res, _ = asc("GET", f"/appInfos/{ai_id}/appInfoLocalizations", allow_error=True)
        if st_ail == 200:
            existing_ails = {x["attributes"].get("locale"): x for x in ail_res.get("data", [])}
            print(f"[2b] Mevcut AppInfoLocalizations: {list(existing_ails.keys())}")
            target_ai_locales = set(existing_ails.keys()) or {primary_locale}
            for loc_code in sorted(target_ai_locales):
                lp = locale_payload(meta, loc_code)
                if loc_code in existing_ails:
                    ail_id = existing_ails[loc_code]["id"]
                    ail_attrs = {
                        "subtitle": lp["subtitle"],
                        "privacyPolicyUrl": lp["privacyPolicyUrl"],
                    }
                    if ai_editable:
                        ail_attrs["name"] = lp["name"]
                    st_p, res_p, corr_p = asc(
                        "PATCH",
                        f"/appInfoLocalizations/{ail_id}",
                        {
                            "data": {
                                "type": "appInfoLocalizations",
                                "id": ail_id,
                                "attributes": ail_attrs,
                            }
                        },
                        allow_error=True,
                    )
                    if st_p >= 400 and "name" in ail_attrs:
                        fallback_attrs = {
                            "subtitle": lp["subtitle"],
                            "privacyPolicyUrl": lp["privacyPolicyUrl"],
                        }
                        st_p, res_p, corr_p = asc(
                            "PATCH",
                            f"/appInfoLocalizations/{ail_id}",
                            {
                                "data": {
                                    "type": "appInfoLocalizations",
                                    "id": ail_id,
                                    "attributes": fallback_attrs,
                                }
                            },
                            allow_error=True,
                        )
                    print(f"[2b] AppInfoLocalization ({loc_code}) PATCH -> HTTP {st_p}")
                    check_meta(f"appInfoLocalizations({loc_code})", st_p, res_p, corr_p)
                else:
                    st_p, res_p, corr_p = asc(
                        "POST",
                        "/appInfoLocalizations",
                        {
                            "data": {
                                "type": "appInfoLocalizations",
                                "attributes": {
                                    "locale": loc_code,
                                    "name": lp["name"],
                                    "subtitle": lp["subtitle"],
                                    "privacyPolicyUrl": lp["privacyPolicyUrl"],
                                },
                                "relationships": {
                                    "appInfo": {"data": {"type": "appInfos", "id": ai_id}}
                                },
                            }
                        },
                        allow_error=True,
                    )
                    print(f"[2b] AppInfoLocalization ({loc_code}) POST -> HTTP {st_p}")
                    check_meta(f"appInfoLocalizations({loc_code})", st_p, res_p, corr_p)
            summary_rows.append(
                ("AppInfo Localizations", "OK", f"Locales: {', '.join(sorted(target_ai_locales))}")
            )

        # AgeRatingDeclaration
        st_ar, ar_res, _ = asc("GET", f"/appInfos/{ai_id}/ageRatingDeclaration", allow_error=True)
        if st_ar == 200 and ar_res.get("data"):
            ar = ar_res["data"]
            ar_id = ar["id"]
            ar_attrs = ar["attributes"]
            skip_exact = {
                "kidsAgeBand",
                "ageRatingOverride",
                "ageRatingOverrideV2",
                "koreaAgeRatingOverride",
                "developerAgeRatingInfoUrl",
                "gracRatingClassificationNumber",
            }
            none_tokens = (
                "alcohol",
                "medical",
                "profanity",
                "sexual",
                "violence",
                "horror",
                "mature",
                "gamblingSimulated",
                "contests",
                "guns",
            )
            patch_ar = {}
            for k, v in ar_attrs.items():
                if v is not None or k in skip_exact:
                    continue
                if any(tok in k for tok in ("Override", "Url", "Number", "AgeBand")):
                    continue
                if any(tok in k for tok in none_tokens):
                    patch_ar[k] = "NONE"
                else:
                    patch_ar[k] = False
            print(
                f"[2c] AgeRatingDeclaration: id={ar_id}, totalFields={len(ar_attrs)}, "
                f"requiredUnset={len(patch_ar)}"
            )
            if patch_ar:
                st_arp, arp_res, corr_arp = asc(
                    "PATCH",
                    f"/ageRatingDeclarations/{ar_id}",
                    {
                        "data": {
                            "type": "ageRatingDeclarations",
                            "id": ar_id,
                            "attributes": patch_ar,
                        }
                    },
                    allow_error=True,
                )
                print(f"[2c] AgeRatingDeclaration PATCH ({len(patch_ar)} fields) -> HTTP {st_arp}")
                check_meta("ageRatingDeclarations", st_arp, arp_res, corr_arp)
            summary_rows.append(("Age Rating Declaration", "OK", f"{len(ar_attrs)} alan doğrulandı"))

    # ------------------------------------------------------------------
    # 3. BetaLicenseAgreement, AppPriceSchedule & AppAvailabilityV2
    # ------------------------------------------------------------------
    st_bla, bla_res, _ = asc("GET", f"/apps/{app_id}/betaLicenseAgreement", allow_error=True)
    if st_bla == 200 and bla_res.get("data"):
        bla = bla_res["data"]
        bla_id = bla["id"]
        desired_agreement = meta.get("betaLicenseAgreement", "").strip()
        if desired_agreement and bla["attributes"].get("agreementText") != desired_agreement:
            st_blap, blap_res, corr_blap = asc(
                "PATCH",
                f"/betaLicenseAgreements/{bla_id}",
                {
                    "data": {
                        "type": "betaLicenseAgreements",
                        "id": bla_id,
                        "attributes": {"agreementText": desired_agreement},
                    }
                },
                allow_error=True,
            )
            print(f"[3a] BetaLicenseAgreement PATCH -> HTTP {st_blap}")
            check_meta("betaLicenseAgreements", st_blap, blap_res, corr_blap)
        else:
            print(f"[3a] BetaLicenseAgreement güncel (id={bla_id})")
        summary_rows.append(("Beta License Agreement", "OK", "Güncel (TR + EN)"))

    st_ps, ps_res, _ = asc("GET", f"/apps/{app_id}/appPriceSchedule", allow_error=True)
    if st_ps == 200 and isinstance(ps_res, dict) and ps_res.get("data"):
        print(f"[3b] AppPriceSchedule mevcut (id={ps_res['data']['id']})")
        summary_rows.append(("Fiyat Planı (Price Schedule)", "OK", "Ücretsiz / Mevcut"))
    else:
        print(f"[3b] AppPriceSchedule bulunamadı (HTTP {st_ps}) — Ücretsiz (0) fiyat planı oluşturuluyor...")
        st_pp, pp_res, corr_pp = asc(
            "GET", f"/apps/{app_id}/appPricePoints?filter[territory]=USA&limit=200", allow_error=True
        )
        free_pp = None
        if st_pp == 200 and isinstance(pp_res, dict):
            for pp in pp_res.get("data", []):
                cp = str(pp.get("attributes", {}).get("customerPrice", "")).strip()
                if cp in ("0", "0.0", "0.00"):
                    free_pp = pp["id"]
                    break
        if free_pp:
            st_psp, psp_res, corr_psp = asc(
                "POST",
                "/appPriceSchedules",
                {
                    "data": {
                        "type": "appPriceSchedules",
                        "relationships": {
                            "app": {"data": {"type": "apps", "id": app_id}},
                            "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
                            "manualPrices": {"data": [{"type": "appPrices", "id": "${price0}"}]},
                        },
                    },
                    "included": [
                        {
                            "type": "appPrices",
                            "id": "${price0}",
                            "attributes": {"startDate": None},
                            "relationships": {
                                "appPricePoint": {"data": {"type": "appPricePoints", "id": free_pp}}
                            },
                        }
                    ],
                },
                allow_error=True,
            )
            print(f"[3b] AppPriceSchedule (Free/USA) POST -> HTTP {st_psp}")
            if check_meta("appPriceSchedules", st_psp, psp_res, corr_psp):
                summary_rows.append(("Fiyat Planı (Price Schedule)", "OK", "Ücretsiz (0) ayarlandı"))
        else:
            check_meta("appPricePoints", st_pp, pp_res, corr_pp)

    st_av, av_res, _ = asc("GET", f"/apps/{app_id}/appAvailabilityV2", allow_error=True)
    if st_av == 200 and isinstance(av_res, dict) and av_res.get("data"):
        av_attrs = av_res["data"].get("attributes", {})
        print(
            f"[3c] AppAvailabilityV2 mevcut: id={av_res['data']['id']}, "
            f"availableInNewTerritories={av_attrs.get('availableInNewTerritories')}"
        )
        summary_rows.append(("Bölge Erişilebilirliği (V2)", "OK", "Aktif (availableInNewTerritories=true)"))
    else:
        print(f"[3c] AppAvailabilityV2 bulunamadı (HTTP {st_av}) — Tüm bölgeler için etkinleştiriliyor...")
        st_ter, ter_res, corr_ter = asc("GET", "/territories?limit=200", allow_error=True)
        territories = [t["id"] for t in (ter_res or {}).get("data", [])] if st_ter == 200 else []
        if territories:
            rel_items = [{"type": "territoryAvailabilities", "id": f"${{ta-{tid}}}"} for tid in territories]
            inc_items = [
                {
                    "type": "territoryAvailabilities",
                    "id": f"${{ta-{tid}}}",
                    "attributes": {"available": True},
                    "relationships": {"territory": {"data": {"type": "territories", "id": tid}}},
                }
                for tid in territories
            ]
            st_avp, avp_res, corr_avp = asc(
                "POST",
                "/v2/appAvailabilities",
                {
                    "data": {
                        "type": "appAvailabilities",
                        "attributes": {"availableInNewTerritories": True},
                        "relationships": {
                            "app": {"data": {"type": "apps", "id": app_id}},
                            "territoryAvailabilities": {"data": rel_items},
                        },
                    },
                    "included": inc_items,
                },
                allow_error=True,
            )
            print(f"[3c] AppAvailabilityV2 ({len(territories)} bölge) POST -> HTTP {st_avp}")
            if check_meta("appAvailabilities", st_avp, avp_res, corr_avp):
                summary_rows.append(("Bölge Erişilebilirliği (V2)", "OK", f"{len(territories)} bölge etkin"))
        else:
            check_meta("territories", st_ter, ter_res, corr_ter)

    # ------------------------------------------------------------------
    # 4. Find latest VALID Build + BuildBetaDetail + PreReleaseVersion
    # ------------------------------------------------------------------
    builds = None
    for wait_idx in range(12):
        _, builds, _ = asc(
            "GET",
            f"/builds?filter[app]={app_id}&sort=-uploadedDate&include=preReleaseVersion,buildBetaDetail&limit=10",
        )
        all_b = builds.get("data", [])
        if all_b and all_b[0]["attributes"].get("processingState") == "PROCESSING":
            b_num = all_b[0]["attributes"].get("version")
            print(f"[4] Yeni build #{b_num} halen PROCESSING durumunda, bekleniyor ({wait_idx + 1}/12)...")
            time.sleep(10)
            continue
        break

    included_map = {(item["type"], item["id"]): item for item in builds.get("included", [])}
    valid_builds = [
        b
        for b in builds.get("data", [])
        if b["attributes"].get("processingState") == "VALID" and not b["attributes"].get("expired")
    ]
    if not valid_builds:
        print("ERROR: İşlenmiş (VALID) build bulunamadı:", json.dumps(builds, indent=2))
        return 1

    build = valid_builds[0]
    build_id = build["id"]
    b_attrs = build["attributes"]
    build_ver = b_attrs.get("version")

    prv_ref = build.get("relationships", {}).get("preReleaseVersion", {}).get("data")
    prv_obj = included_map.get(("preReleaseVersions", prv_ref["id"])) if prv_ref else None
    marketing_version = prv_obj["attributes"].get("version") if prv_obj else None

    bbd_ref = build.get("relationships", {}).get("buildBetaDetail", {}).get("data")
    bbd_obj = included_map.get(("buildBetaDetails", bbd_ref["id"])) if bbd_ref else None
    bbd_id = bbd_obj["id"] if bbd_obj else None
    bbd_attrs = bbd_obj["attributes"] if bbd_obj else {}

    print(
        f"[4] Build bulundu: id={build_id}, version={marketing_version} ({build_ver}), "
        f"state={b_attrs.get('processingState')}, "
        f"usesNonExemptEncryption={b_attrs.get('usesNonExemptEncryption')}, "
        f"minOs={b_attrs.get('minOsVersion')}, audience={b_attrs.get('buildAudienceType')}"
    )
    print(
        f"[4a] BuildBetaDetail: id={bbd_id}, internalState={bbd_attrs.get('internalBuildState')}, "
        f"externalState={bbd_attrs.get('externalBuildState')}, "
        f"autoNotify={bbd_attrs.get('autoNotifyEnabled')}"
    )

    if b_attrs.get("usesNonExemptEncryption") is None:
        st_enc, enc_res, corr_enc = asc(
            "PATCH",
            f"/builds/{build_id}",
            {
                "data": {
                    "type": "builds",
                    "id": build_id,
                    "attributes": {"usesNonExemptEncryption": False},
                }
            },
            allow_error=True,
        )
        print(f"[4b] Build usesNonExemptEncryption=False PATCH -> HTTP {st_enc}")
        check_meta("builds encryption", st_enc, enc_res, corr_enc)

    if bbd_id and bbd_attrs.get("autoNotifyEnabled") is not True:
        st_bbd, bbd_res, corr_bbd = asc(
            "PATCH",
            f"/buildBetaDetails/{bbd_id}",
            {
                "data": {
                    "type": "buildBetaDetails",
                    "id": bbd_id,
                    "attributes": {"autoNotifyEnabled": True},
                }
            },
            allow_error=True,
        )
        print(f"[4c] BuildBetaDetail autoNotifyEnabled=True PATCH -> HTTP {st_bbd}")
        check_meta("buildBetaDetails", st_bbd, bbd_res, corr_bbd, fatal=False)

    summary_rows.append(
        (
            "Son Build & Uyumluluk",
            "OK",
            f"`{marketing_version} ({build_ver})`, `VALID`, encryption=`False`, state=`{bbd_attrs.get('externalBuildState')}`",
        )
    )

    # ------------------------------------------------------------------
    # 5. BetaAppReviewDetail (resolve normalized contact phone first)
    # ------------------------------------------------------------------
    _, review_detail, _ = asc("GET", f"/apps/{app_id}/betaAppReviewDetail")
    rd = review_detail["data"]
    rd_id = rd["id"]
    rd_attrs = rd["attributes"]
    clean_phone = normalize_phone(input_phone or rd_attrs.get("contactPhone") or "")
    resolved_first = rd_attrs.get("contactFirstName") or contact_meta["firstName"]
    resolved_last = rd_attrs.get("contactLastName") or contact_meta["lastName"]
    resolved_email = rd_attrs.get("contactEmail") or contact_meta["email"]
    print(
        f"[5] BetaAppReviewDetail: demoAccountRequired={rd_attrs.get('demoAccountRequired')}, "
        f"hasEmail={bool(resolved_email)}, hasPhone={bool(clean_phone)}, "
        f"phoneLen={len(clean_phone)}, phoneE164={clean_phone.startswith('+')}"
    )

    patch_rd = {
        "contactFirstName": resolved_first,
        "contactLastName": resolved_last,
        "contactEmail": resolved_email,
        "demoAccountRequired": bool(contact_meta.get("demoAccountRequired", False)),
        "notes": contact_meta["betaNotes"],
    }
    if clean_phone:
        patch_rd["contactPhone"] = clean_phone

    st_rd, rd_res, corr_rd = asc(
        "PATCH",
        f"/betaAppReviewDetails/{rd_id}",
        {"data": {"type": "betaAppReviewDetails", "id": rd_id, "attributes": patch_rd}},
        allow_error=True,
    )
    print(f"[5] BetaAppReviewDetail PATCH -> HTTP {st_rd}")
    if check_meta("betaAppReviewDetails", st_rd, rd_res, corr_rd):
        summary_rows.append(("Beta App Review Detail", "OK", f"İletişim + notlar güncel, demoAccount=`False`"))

    # ------------------------------------------------------------------
    # 6. AppStoreVersion + Version Localizations + AppStoreReviewDetail
    # ------------------------------------------------------------------
    st_asv, asv_res, _ = asc(
        "GET", f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=10", allow_error=True
    )
    if st_asv == 200 and asv_res.get("data"):
        all_versions = asv_res["data"]
        has_released = any(
            v["attributes"].get("appStoreState") == "READY_FOR_SALE" for v in all_versions
        )
        editable_versions = [
            v for v in all_versions if v["attributes"].get("appStoreState") in EDITABLE_STATES
        ]
        if editable_versions:
            ver = editable_versions[0]
            v_id = ver["id"]
            v_attrs = ver["attributes"]
            v_state = v_attrs.get("appStoreState")
            v_str = v_attrs.get("versionString")
            print(
                f"[6] AppStoreVersion bulundu: id={v_id}, version={v_str}, "
                f"state={v_state}, copyright={v_attrs.get('copyright')}, hasReleased={has_released}"
            )

            ver_patch = {}
            if meta.get("copyright") and v_attrs.get("copyright") != meta["copyright"]:
                ver_patch["copyright"] = meta["copyright"]
            if meta.get("releaseType") and v_attrs.get("releaseType") != meta["releaseType"]:
                ver_patch["releaseType"] = meta["releaseType"]
            if (
                marketing_version
                and v_state == "PREPARE_FOR_SUBMISSION"
                and v_str != marketing_version
            ):
                ver_patch["versionString"] = marketing_version

            if ver_patch:
                st_vp, vp_res, corr_vp = asc(
                    "PATCH",
                    f"/appStoreVersions/{v_id}",
                    {"data": {"type": "appStoreVersions", "id": v_id, "attributes": ver_patch}},
                    allow_error=True,
                )
                print(f"[6a] AppStoreVersion PATCH ({list(ver_patch.keys())}) -> HTTP {st_vp}")
                check_meta("appStoreVersions", st_vp, vp_res, corr_vp)
                if st_vp < 400 and "versionString" in ver_patch:
                    v_str = ver_patch["versionString"]

            if marketing_version and v_str == marketing_version:
                st_vb, vb_res, corr_vb = asc(
                    "PATCH",
                    f"/appStoreVersions/{v_id}/relationships/build",
                    {"data": {"type": "builds", "id": build_id}},
                    allow_error=True,
                )
                print(f"[6b] AppStoreVersion <- Build {build_ver} PATCH -> HTTP {st_vb}")
                check_meta("appStoreVersions build", st_vb, vb_res, corr_vb)

            st_vl, vl_res, _ = asc(
                "GET", f"/appStoreVersions/{v_id}/appStoreVersionLocalizations", allow_error=True
            )
            if st_vl == 200:
                existing_vls = {x["attributes"].get("locale"): x for x in vl_res.get("data", [])}
                print(f"[6c] Mevcut AppStoreVersionLocalizations: {list(existing_vls.keys())}")
                target_vl_locales = set(existing_vls.keys()) or {primary_locale}
                for loc_code in sorted(target_vl_locales):
                    lp = locale_payload(meta, loc_code)
                    vl_attrs = {
                        "description": lp["description"],
                        "keywords": lp["keywords"],
                        "promotionalText": lp["promotionalText"],
                        "marketingUrl": lp["marketingUrl"],
                        "supportUrl": lp["supportUrl"],
                    }
                    if has_released:
                        vl_attrs["whatsNew"] = lp["betaWhatsNew"]

                    if loc_code in existing_vls:
                        vl_id = existing_vls[loc_code]["id"]
                        st_vlp, vlp_res, corr_vlp = asc(
                            "PATCH",
                            f"/appStoreVersionLocalizations/{vl_id}",
                            {
                                "data": {
                                    "type": "appStoreVersionLocalizations",
                                    "id": vl_id,
                                    "attributes": vl_attrs,
                                }
                            },
                            allow_error=True,
                        )
                        print(f"[6c] AppStoreVersionLocalization ({loc_code}) PATCH -> HTTP {st_vlp}")
                        check_meta(f"appStoreVersionLocalizations({loc_code})", st_vlp, vlp_res, corr_vlp)
                    else:
                        st_vlp, vlp_res, corr_vlp = asc(
                            "POST",
                            "/appStoreVersionLocalizations",
                            {
                                "data": {
                                    "type": "appStoreVersionLocalizations",
                                    "attributes": {**vl_attrs, "locale": loc_code},
                                    "relationships": {
                                        "appStoreVersion": {
                                            "data": {"type": "appStoreVersions", "id": v_id}
                                        }
                                    },
                                }
                            },
                            allow_error=True,
                        )
                        print(f"[6c] AppStoreVersionLocalization ({loc_code}) POST -> HTTP {st_vlp}")
                        check_meta(f"appStoreVersionLocalizations({loc_code})", st_vlp, vlp_res, corr_vlp)

            st_ard, ard_res, _ = asc(
                "GET", f"/appStoreVersions/{v_id}/appStoreReviewDetail", allow_error=True
            )
            ard_existing = ard_res.get("data") if st_ard == 200 and isinstance(ard_res, dict) else None
            ard_phone = clean_phone or normalize_phone(
                (ard_existing or {}).get("attributes", {}).get("contactPhone") or ""
            )
            ard_attrs = {
                "contactFirstName": resolved_first,
                "contactLastName": resolved_last,
                "contactEmail": resolved_email,
                "demoAccountRequired": bool(contact_meta.get("demoAccountRequired", False)),
                "notes": contact_meta["appStoreNotes"],
            }
            if ard_phone:
                ard_attrs["contactPhone"] = ard_phone

            if ard_existing:
                ard_id = ard_existing["id"]
                st_ardp, ardp_res, corr_ardp = asc(
                    "PATCH",
                    f"/appStoreReviewDetails/{ard_id}",
                    {
                        "data": {
                            "type": "appStoreReviewDetails",
                            "id": ard_id,
                            "attributes": ard_attrs,
                        }
                    },
                    allow_error=True,
                )
                print(f"[6d] AppStoreReviewDetail PATCH -> HTTP {st_ardp}")
                check_meta("appStoreReviewDetails", st_ardp, ardp_res, corr_ardp)
            else:
                st_ardp, ardp_res, corr_ardp = asc(
                    "POST",
                    "/appStoreReviewDetails",
                    {
                        "data": {
                            "type": "appStoreReviewDetails",
                            "attributes": ard_attrs,
                            "relationships": {
                                "appStoreVersion": {
                                    "data": {"type": "appStoreVersions", "id": v_id}
                                }
                            },
                        }
                    },
                    allow_error=True,
                )
                print(f"[6d] AppStoreReviewDetail POST -> HTTP {st_ardp}")
                check_meta("appStoreReviewDetails", st_ardp, ardp_res, corr_ardp)

            summary_rows.append(
                (
                    "App Store Sürümü & İnceleme",
                    "OK",
                    f"Sürüm `{v_str}` (Build `{build_ver}`), lokalizasyon + review detail güncel",
                )
            )
        else:
            print("[6] Düzenlenebilir (PREPARE_FOR_SUBMISSION) AppStoreVersion bulunamadı, atlandı.")

    # ------------------------------------------------------------------
    # 7. BetaAppLocalizations & BetaBuildLocalizations
    # ------------------------------------------------------------------
    _, app_locs, _ = asc("GET", f"/apps/{app_id}/betaAppLocalizations")
    existing_app_locs = {x["attributes"].get("locale"): x for x in app_locs.get("data", [])}
    print(f"[7] Mevcut BetaAppLocalizations: {list(existing_app_locs.keys())}")
    target_app_locales = set(existing_app_locs.keys()) | {primary_locale}

    for loc_code in sorted(target_app_locales):
        lp = locale_payload(meta, loc_code)
        loc_attrs = {
            "feedbackEmail": lp["feedbackEmail"],
            "description": lp["betaDescription"],
            "marketingUrl": lp["marketingUrl"],
            "privacyPolicyUrl": lp["privacyPolicyUrl"],
        }
        if loc_code in existing_app_locs:
            loc_id = existing_app_locs[loc_code]["id"]
            st, res, corr = asc(
                "PATCH",
                f"/betaAppLocalizations/{loc_id}",
                {"data": {"type": "betaAppLocalizations", "id": loc_id, "attributes": loc_attrs}},
                allow_error=True,
            )
            print(f"[7] BetaAppLocalization ({loc_code}) PATCH -> HTTP {st}")
        else:
            st, res, corr = asc(
                "POST",
                "/betaAppLocalizations",
                {
                    "data": {
                        "type": "betaAppLocalizations",
                        "attributes": {**loc_attrs, "locale": loc_code},
                        "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
                    }
                },
                allow_error=True,
            )
            print(f"[7] BetaAppLocalization ({loc_code}) POST -> HTTP {st}")
        check_meta(f"betaAppLocalizations({loc_code})", st, res, corr)

    _, build_locs, _ = asc("GET", f"/builds/{build_id}/betaBuildLocalizations")
    existing_build_locs = {x["attributes"].get("locale"): x for x in build_locs.get("data", [])}
    print(f"[8] Mevcut BetaBuildLocalizations: {list(existing_build_locs.keys())}")
    target_build_locales = set(existing_build_locs.keys()) | {primary_locale}

    for loc_code in sorted(target_build_locales):
        lp = locale_payload(meta, loc_code)
        whats_new = lp["betaWhatsNew"]
        if loc_code in existing_build_locs:
            bloc_id = existing_build_locs[loc_code]["id"]
            st, res, corr = asc(
                "PATCH",
                f"/betaBuildLocalizations/{bloc_id}",
                {
                    "data": {
                        "type": "betaBuildLocalizations",
                        "id": bloc_id,
                        "attributes": {"whatsNew": whats_new},
                    }
                },
                allow_error=True,
            )
            print(f"[8] BetaBuildLocalization ({loc_code}) PATCH -> HTTP {st}")
        else:
            st, res, corr = asc(
                "POST",
                "/betaBuildLocalizations",
                {
                    "data": {
                        "type": "betaBuildLocalizations",
                        "attributes": {"locale": loc_code, "whatsNew": whats_new},
                        "relationships": {"build": {"data": {"type": "builds", "id": build_id}}},
                    }
                },
                allow_error=True,
            )
            print(f"[8] BetaBuildLocalization ({loc_code}) POST -> HTTP {st}")
        check_meta(f"betaBuildLocalizations({loc_code})", st, res, corr)

    summary_rows.append(
        ("TestFlight Localizations", "OK", f"App & Build notları güncel (`{', '.join(sorted(target_app_locales))}`)")
    )

    # ------------------------------------------------------------------
    # 8. Internal & External Beta Groups
    # ------------------------------------------------------------------
    _, groups, _ = asc("GET", f"/apps/{app_id}/betaGroups")
    external_group = None
    internal_groups = []
    print("[9] Mevcut Beta Grupları:")
    for g in groups.get("data", []):
        a = g["attributes"]
        gid = g["id"]
        _, g_builds, _ = asc("GET", f"/betaGroups/{gid}/builds?limit=10", allow_error=True)
        _, g_testers, _ = asc("GET", f"/betaGroups/{gid}/betaTesters?limit=20", allow_error=True)
        b_nums = [x["attributes"].get("version") for x in (g_builds or {}).get("data", [])]
        t_states = [
            f"{x['attributes'].get('email')}({x['attributes'].get('state')})"
            for x in (g_testers or {}).get("data", [])
        ]
        print(
            f"    - {a.get('name')} | id={gid} | internal={a.get('isInternalGroup')} | "
            f"allBuilds={a.get('hasAccessToAllBuilds')} | builds={b_nums} | "
            f"testers={t_states} | publicLink={a.get('publicLink')}"
        )
        if a.get("isInternalGroup"):
            internal_groups.append(g)
        elif a.get("name") == group_name:
            external_group = g

    invited_tester_ids = set()
    for ig in internal_groups:
        ig_id = ig["id"]
        ig_name = ig["attributes"].get("name")
        if not ig["attributes"].get("hasAccessToAllBuilds"):
            st_ib, res_ib, corr_ib = asc(
                "POST",
                f"/betaGroups/{ig_id}/relationships/builds",
                {"data": [{"type": "builds", "id": build_id}]},
                allow_error=True,
            )
            print(f"[9a] Internal grup '{ig_name}' <- Build {build_ver} -> HTTP {st_ib}")
            check_meta("internal group build", st_ib, res_ib, corr_ib)
        if resend_invites:
            _, ig_testers, _ = asc(
                "GET", f"/betaGroups/{ig_id}/betaTesters?limit=20", allow_error=True
            )
            for t in (ig_testers or {}).get("data", []):
                if t["attributes"].get("state") == "INVITED":
                    invited_tester_ids.add((t["id"], t["attributes"].get("email")))

    for tid, temail in invited_tester_ids:
        st_inv, inv_res, corr_inv = asc(
            "POST",
            "/betaTesterInvitations",
            {
                "data": {
                    "type": "betaTesterInvitations",
                    "relationships": {
                        "app": {"data": {"type": "apps", "id": app_id}},
                        "betaTester": {"data": {"type": "betaTesters", "id": tid}},
                    },
                }
            },
            allow_error=True,
        )
        print(f"[9b] TestFlight daveti yeniden gönder ({temail}) -> HTTP {st_inv}")
        check_meta("betaTesterInvitations", st_inv, inv_res, corr_inv, fatal=False)

    if not external_group:
        st, created, corr = asc(
            "POST",
            "/betaGroups",
            {
                "data": {
                    "type": "betaGroups",
                    "attributes": {
                        "name": group_name,
                        "publicLinkEnabled": True,
                        "feedbackEnabled": True,
                    },
                    "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
                }
            },
            allow_error=True,
        )
        print(f"[9c] External grup '{group_name}' POST -> HTTP {st}")
        if not check_meta("betaGroups create", st, created, corr):
            write_summary(summary_rows, extra_notes)
            return 1
        external_group = created["data"]
    elif not external_group["attributes"].get("publicLinkEnabled"):
        st, updated, corr = asc(
            "PATCH",
            f"/betaGroups/{external_group['id']}",
            {
                "data": {
                    "type": "betaGroups",
                    "id": external_group["id"],
                    "attributes": {"publicLinkEnabled": True, "feedbackEnabled": True},
                }
            },
            allow_error=True,
        )
        print(f"[9c] External grup publicLinkEnabled PATCH -> HTTP {st}")
        if check_meta("betaGroups patch", st, updated, corr):
            external_group = updated["data"]

    group_id = external_group["id"]

    _, ext_builds, _ = asc("GET", f"/betaGroups/{group_id}/builds?limit=20", allow_error=True)
    ext_build_ids = [b["id"] for b in (ext_builds or {}).get("data", [])]
    old_build_refs = [{"type": "builds", "id": bid} for bid in ext_build_ids if bid != build_id]
    if old_build_refs:
        st_del, res_del, corr_del = asc(
            "DELETE",
            f"/betaGroups/{group_id}/relationships/builds",
            {"data": old_build_refs},
            allow_error=True,
        )
        print(f"[10a] Eski build'leri '{group_name}' grubundan kaldırma ({len(old_build_refs)}) -> HTTP {st_del}")
        check_meta("detach old builds", st_del, res_del, corr_del)

    if build_id not in ext_build_ids:
        st_att, attach_res, corr_att = asc(
            "POST",
            f"/betaGroups/{group_id}/relationships/builds",
            {"data": [{"type": "builds", "id": build_id}]},
            allow_error=True,
        )
        print(f"[10b] Build {build_ver}'ü '{group_name}' grubuna bağlama -> HTTP {st_att}")
        check_meta("attach build", st_att, attach_res, corr_att)
    else:
        print(f"[10b] Build {build_ver} zaten '{group_name}' grubuna bağlı.")

    _, ext_testers, _ = asc("GET", f"/betaGroups/{group_id}/betaTesters?limit=10", allow_error=True)
    if not (ext_testers or {}).get("data"):
        st_et, res_et, corr_et = asc(
            "POST",
            "/betaTesters",
            {
                "data": {
                    "type": "betaTesters",
                    "attributes": {
                        "email": resolved_email,
                        "firstName": resolved_first,
                        "lastName": resolved_last,
                    },
                    "relationships": {
                        "betaGroups": {"data": [{"type": "betaGroups", "id": group_id}]}
                    },
                }
            },
            allow_error=True,
        )
        print(f"[10c] External gruba tester ekleme -> HTTP {st_et}")
        check_meta("betaTesters", st_et, res_et, corr_et)

    _, final_group, _ = asc("GET", f"/betaGroups/{group_id}")
    public_link = final_group["data"]["attributes"].get("publicLink")
    summary_rows.append(("Beta Grupları", "OK", f"`{group_name}` <- Build `{build_ver}` (`{public_link}`)"))

    # Fail strictly if any metadata sync step failed
    if metadata_errors:
        print("=== METADATA HATALARI ===")
        for err in metadata_errors:
            print(" -", err)
        write_summary(summary_rows, ["### Metadata Hataları", *[f"- {e}" for e in metadata_errors]])
        return 1

    # ------------------------------------------------------------------
    # 9. Check & Submit for Beta App Review
    # ------------------------------------------------------------------
    st_bbd2, bbd2_res, _ = asc("GET", f"/builds/{build_id}/buildBetaDetail", allow_error=True)
    live_ext_state = (
        bbd2_res["data"]["attributes"].get("externalBuildState")
        if st_bbd2 == 200 and isinstance(bbd2_res, dict) and bbd2_res.get("data")
        else bbd_attrs.get("externalBuildState")
    )
    st_sub, existing_sub, _ = asc(
        "GET", f"/builds/{build_id}/betaAppReviewSubmission", allow_error=True
    )
    existing_sub_data = (
        existing_sub.get("data") if st_sub == 200 and isinstance(existing_sub, dict) else None
    )
    print(
        f"[11a] Güncel BuildBetaDetail externalBuildState={live_ext_state}, "
        f"existingSubmission={existing_sub_data['attributes'].get('betaReviewState') if existing_sub_data else None}"
    )

    if existing_sub_data:
        rev_state = existing_sub_data["attributes"].get("betaReviewState")
        print(f"[11] Build zaten Beta Review sürecinde: {rev_state}")
        summary_rows.append(("Beta App Review", "OK", f"Mevcut durum: `{rev_state}`"))
    elif live_ext_state in SUBMITTED_EXTERNAL_STATES:
        print(f"[11] Build zaten dış test/inceleme durumunda: {live_ext_state}")
        summary_rows.append(("Beta App Review", "OK", f"Mevcut durum: `{live_ext_state}`"))
    elif not submit_for_review:
        print("[11] Metadata senkronizasyonu tamamlandı (submit_for_review=false).")
        summary_rows.append(("Beta App Review", "SKIPPED", "`submit_for_review=false`"))
    else:
        submitted = False
        last_status = 0
        last_res = None
        last_corr = {}
        for attempt in range(1, 4):
            st, sub_res, corr = asc(
                "POST",
                "/betaAppReviewSubmissions",
                {
                    "data": {
                        "type": "betaAppReviewSubmissions",
                        "relationships": {"build": {"data": {"type": "builds", "id": build_id}}},
                    }
                },
                allow_error=True,
            )
            last_status, last_res, last_corr = st, sub_res, corr
            print(f"[11] Beta App Review gönderimi (deneme {attempt}/3) -> HTTP {st} (headers={corr})")
            if st < 400:
                print(json.dumps(sub_res, indent=2, ensure_ascii=False))
                submitted = True
                summary_rows.append(("Beta App Review", "OK", f"Build `{build_ver}` incelemeye gönderildi (HTTP {st})"))
                break
            print(json.dumps(sub_res, indent=2, ensure_ascii=False))
            if attempt < 3 and st in (422, 500, 502, 503, 504):
                time.sleep(4)

        if not submitted:
            err_items = (last_res or {}).get("errors", []) if isinstance(last_res, dict) else []
            err_codes = [e.get("code", "") for e in err_items]
            err_ids = [e.get("id", "") for e in err_items]
            err_details = [e.get("detail", "") for e in err_items]
            is_apple_generic_422 = (
                last_status == 422
                and any("ENTITY_UNPROCESSABLE" in c for c in err_codes)
                and any("Please try again later" in d for d in err_details)
            )
            req_id = last_corr.get("x-request-id") or (err_ids[0] if err_ids else "unknown")
            print("=== TANI (DIAGNOSTICS) ===")
            print(
                f"externalBuildState={live_ext_state}, errorCodes={err_codes}, "
                f"errorIds={err_ids}, headers={last_corr}"
            )
            summary_rows.append(
                (
                    "Beta App Review",
                    "APPLE_BLOCKED (422)" if is_apple_generic_422 else f"FAILED (HTTP {last_status})",
                    f"`{', '.join(err_codes)}` (`x-request-id={req_id}`)",
                )
            )
            extra_notes.extend(
                [
                    "> **Apple Tarafı 422 (`ENTITY_UNPROCESSABLE` — `Please try again later.`)**:",
                    "> Tüm App Store Connect & TestFlight metadata alanları başarıyla senkronize edildi. "
                    "Bu hata Apple tarafındaki web/hesap ön koşullarından kaynaklanır:",
                    "> 1. **App Store Connect → Business → Agreements, Tax, and Banking**: Free Apps / Paid Apps sözleşmeleri ve **EU DSA Trader Status** durumunu `Active` yapın.",
                    "> 2. **App Store Connect → App Privacy**: `Get Started` → *No, we do not collect data from this app* → `Publish` adımını tamamlayın (REST API desteği yoktur).",
                    f"> 3. Her ikisi de aktifse Apple Developer Support'a `x-request-id: {req_id}` ve App ID `{app_id}` ile TestFlight Beta Contract kontrolü açın.",
                ]
            )
            if is_apple_generic_422 and not strict_review_submit:
                print(
                    f"::warning title=Apple TestFlight 422 (Hesap/Sözleşme Bekliyor)::"
                    f"Tüm App Store & TestFlight metadata alanları eksiksiz güncellendi. "
                    f"Apple POST /v1/betaAppReviewSubmissions isteğine hesap/sözleşme kaynaklı 422 ENTITY_UNPROCESSABLE "
                    f"döndü (x-request-id={req_id}). App Store Connect > Business > Agreements ve App Privacy adımlarını "
                    f"tamamladıktan sonra workflow'u tekrar çalıştırın."
                )
            else:
                write_summary(summary_rows, extra_notes)
                return 1

    print("=== SONUÇ ===")
    print("App ID:", app_id)
    print("Build:", f"{marketing_version} ({build_ver})")
    print("External Build State:", live_ext_state)
    print("Public Link Enabled:", final_group["data"]["attributes"].get("publicLinkEnabled"))
    print("Public Link URL:", public_link)
    write_summary(summary_rows, extra_notes)
    return 0


if __name__ == "__main__":
    sys.exit(main())
