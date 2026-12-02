"""Build the Feature Flag Accounts page from a ConfigCat config export.

Usage:
    python build.py path/to/configcat-export.json [--asof "27 Nov 2026"]

Reads src/template.html, fills in the flag data, and writes:
    dist/feature-flag-accounts.html             (content for the claude.ai artifact)
    dist/feature-flag-accounts-standalone.html  (full HTML document to open in a browser)
"""
import argparse, base64, json, re, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENVS = ("Production", "Staging")
POSITIVE = (2, 16, 20)  # CONTAINS ANY OF, IS ONE OF, EQUALS
SKELETON = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
            'body{margin:0;font:14px system-ui,-apple-system,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>')


def accounts(formula):
    """Account codes a flag is switched on for: ['*'] when on by default, None when the flag is missing."""
    if formula is None:
        return None
    if (formula.get("defaultValue") or {}).get("boolValue") is True:
        return ["*"]
    codes = set()
    for rule in formula.get("targetingRules") or []:
        if (rule.get("value") or {}).get("boolValue") is not True:
            continue
        for c in rule.get("conditions") or []:
            if c.get("comparisonAttribute") not in ("AccountCode", "Identifier") or c.get("comparator") not in POSITIVE:
                continue
            cv = c.get("comparisonValue") or {}
            for item in cv.get("stringListValue") or []:
                v = str(item.get("s") or "").strip()
                if v:
                    codes.add(v)
            if cv.get("stringValue"):
                codes.add(str(cv["stringValue"]).strip())
    return sorted(codes)


def asof_from(path, override):
    if override:
        return override
    m = re.search(r"_(\d{4})(\d{2})(\d{2})\d{0,6}\.json$", path.name, re.I)
    d = date(int(m[1]), int(m[2]), int(m[3])) if m else date.today()
    return f"{d.day} {d.strftime('%b %Y')}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("export", type=Path, help="ConfigCat JSON export of Main Config (V2)")
    ap.add_argument("--asof", help="Date shown on the page (default: from the file name, else today)")
    args = ap.parse_args()

    template = (ROOT / "src" / "template.html").read_text(encoding="utf-8")
    flags = json.loads(template.split("const FLAGS=", 1)[1].split(";\n", 1)[0])
    export = json.loads(args.export.read_text(encoding="utf-8"))
    by_env = {e["environmentName"]: {f["settingKey"]: f for f in e.get("evaluationFormulas") or []}
              for e in export.get("configEnvironmentSettingValues") or []}
    if not any(e in by_env for e in ENVS):
        sys.exit("The export has no Production or Staging environment.")

    data = [[name, key, {e: accounts(by_env.get(e, {}).get(key)) if e in by_env else None for e in ENVS}]
            for name, key in flags]
    tpl_b64 = base64.b64encode(template.encode("utf-8")).decode()
    page = (template
            .replace("let DATA=/*@DATA@*/null;", "let DATA=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c") + ";", 1)
            .replace('let ASOF="@ASOF@";', "let ASOF=" + json.dumps(asof_from(args.export, args.asof)) + ";", 1)
            .replace('const TPL="@TPL@";', "const TPL=" + json.dumps(tpl_b64) + ";", 1))

    out = ROOT / "dist"
    out.mkdir(exist_ok=True)
    (out / "feature-flag-accounts.html").write_text(page, encoding="utf-8")
    (out / "feature-flag-accounts-standalone.html").write_text(SKELETON + page + "</body></html>", encoding="utf-8")
    for name, key, envs in data:
        summary = ", ".join(f"{e}: {'all' if v == ['*'] else 'missing' if v is None else len(v)}" for e, v in envs.items())
        print(f"{key:32} {summary}")


if __name__ == "__main__":
    main()
