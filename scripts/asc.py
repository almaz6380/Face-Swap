#!/usr/bin/env python3
"""App Store Connect für FaceReact: Bundle-ID, Signier-Profil, App-Eintrag prüfen, auf Verarbeitung warten.
Übernommen aus scripts/asc.py der Tagebuch-App (gleiche Schlüssel, gleicher Ablauf).

Braucht ASC_KEY_ID, ASC_ISSUER_ID und ASC_KEY_P8 (die .p8-Datei, Base64) in der Umgebung;
`profil` zusätzlich IOS_CERT_PASSWORD für die .p12.
Schreibende Befehle ändern nur mit --ausfuehren etwas.

  python3 scripts/asc.py status
  python3 scripts/asc.py bundle --ausfuehren          # io.github.almaz6380.facereact registrieren
  python3 scripts/asc.py profil --p12 cert.p12 --ausgabe x.mobileprovision --ausfuehren
  python3 scripts/asc.py app                           # bricht ab, wenn die App in App Store Connect fehlt
  python3 scripts/asc.py warten --build 7              # bis Apple den Upload verarbeitet hat
"""
import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BUNDLE_ID = 'io.github.almaz6380.facereact'
APP_NAME = 'FaceReact'
BASE = 'https://api.appstoreconnect.apple.com'


def private_key() -> str:
    raw = os.environ['ASC_KEY_P8'].strip()
    # Stored base64-encoded, like the other apps' secrets; accept a plain PEM too.
    return raw if 'BEGIN' in raw else base64.b64decode(raw).decode()


_token = {'value': '', 'exp': 0}


def token() -> str:
    import jwt  # pyjwt

    now = int(time.time())
    if _token['exp'] - now < 60:
        _token['exp'] = now + 900
        _token['value'] = jwt.encode(
            {'iss': os.environ['ASC_ISSUER_ID'], 'iat': now, 'exp': _token['exp'], 'aud': 'appstoreconnect-v1'},
            private_key(),
            algorithm='ES256',
            headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'},
        )
    return _token['value']


def call(method: str, path: str, body=None, ok=(200, 201, 204)):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header('Authorization', f'Bearer {token()}')
    if data is not None:
        req.add_header('Content-Type', 'application/json')
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req) as res:
                text = res.read().decode()
                return json.loads(text) if text else {}
        except urllib.error.HTTPError as e:
            code, detail = e.code, e.read().decode()
            # Apple answers 5xx now and then; try again before giving up.
            if code >= 500 and attempt < 3:
                print(f'{method} {path} -> {code}, neuer Versuch …', flush=True)
                time.sleep(5 * 3 ** attempt)
                continue
            break
    if code in ok:
        return json.loads(detail) if detail else {}
    sys.exit(f'{method} {path} -> {code}\n{detail[:1500]}')


def get(path: str):
    return call('GET', path)


def find_app():
    data = get(f'/v1/apps?filter[bundleId]={BUNDLE_ID}&fields[apps]=name,bundleId,primaryLocale')['data']
    return data[0] if data else None


def require_app():
    app = find_app()
    if not app:
        sys.exit(
            f'Keine App mit Bundle-ID {BUNDLE_ID} in App Store Connect.\n'
            'Bitte zuerst dort anlegen: Apps → + → Neue App (die App selbst kann die API nicht anlegen).'
        )
    return app


def find_bundle():
    data = get(f'/v1/bundleIds?filter[identifier]={BUNDLE_ID}&fields[bundleIds]=identifier,name')['data']
    # filter[identifier] matches prefixes too, so compare exactly.
    return next((b for b in data if b['attributes']['identifier'] == BUNDLE_ID), None)


# ---------------------------------------------------------------- status

def cmd_status(_args):
    bundle = find_bundle()
    print('Bundle-ID:', 'registriert' if bundle else 'fehlt', f'({BUNDLE_ID})')
    app = find_app()
    if not app:
        print('App: noch nicht in App Store Connect angelegt')
        return
    print(f"App: {app['attributes']['name']} (Apple-ID {app['id']})")
    versions = get(f"/v1/apps/{app['id']}/appStoreVersions?fields[appStoreVersions]=versionString,appStoreState&limit=5")
    for v in versions['data']:
        print(f"  Version {v['attributes']['versionString']}: {v['attributes']['appStoreState']}")
    builds = get(f"/v1/builds?filter[app]={app['id']}&sort=-uploadedDate&limit=5&fields[builds]=version,processingState,uploadedDate")
    for b in builds['data']:
        a = b['attributes']
        print(f"  Build {a['version']}: {a['processingState']} ({a['uploadedDate']})")
    subs = get(f"/v1/reviewSubmissions?filter[app]={app['id']}&limit=5&fields[reviewSubmissions]=state,submittedDate")
    for s in subs['data']:
        print(f"  Prüfung {s['id'][:8]}…: {s['attributes']['state']} eingereicht {s['attributes']['submittedDate']}")


# ---------------------------------------------------------------- bundle ID

def cmd_bundle(args):
    if find_bundle():
        print(f'{BUNDLE_ID} ist schon registriert.')
        return
    if not args.ausfuehren:
        print(f'Probelauf: würde {BUNDLE_ID} als App-ID registrieren.')
        return
    call('POST', '/v1/bundleIds', {
        'data': {'type': 'bundleIds', 'attributes': {'identifier': BUNDLE_ID, 'name': APP_NAME, 'platform': 'IOS'}}
    })
    print(f'{BUNDLE_ID} registriert.')


# ---------------------------------------------------------------- signing profile

def p12_serial(p12: Path, password: str) -> str:
    from cryptography.hazmat.primitives.serialization import pkcs12

    _key, cert, _extra = pkcs12.load_key_and_certificates(p12.read_bytes(), password.encode())
    return format(cert.serial_number, 'X')


def cmd_profil(args):
    p12 = Path(args.p12)
    if not p12.exists():
        sys.exit(f'Fehlt: {p12}')
    serial = p12_serial(p12, os.environ['IOS_CERT_PASSWORD']).lstrip('0')
    certs = get('/v1/certificates?filter[certificateType]=DISTRIBUTION,IOS_DISTRIBUTION&fields[certificates]=serialNumber,name,expirationDate')['data']
    cert = next((c for c in certs if c['attributes']['serialNumber'].upper().lstrip('0') == serial), None)
    if not cert:
        sys.exit('Das Zertifikat aus IOS_CERT_P12_BASE64 gehört zu keinem gültigen Distributionszertifikat des Teams.')
    bundle = find_bundle()
    if not bundle:
        sys.exit('Bundle-ID fehlt – zuerst: python3 scripts/asc.py bundle --ausfuehren')
    name = 'FaceReact App Store'
    if not args.ausfuehren:
        print(f"Probelauf: würde Profil „{name}“ mit Zertifikat {cert['attributes']['name']} "
              f"(gültig bis {cert['attributes']['expirationDate'][:10]}) anlegen.")
        return
    # A profile is tied to one certificate; replace older ones with the same name.
    for old in get(f"/v1/bundleIds/{bundle['id']}/profiles?fields[profiles]=name")['data']:
        if old['attributes']['name'] == name:
            call('DELETE', f"/v1/profiles/{old['id']}")
    created = call('POST', '/v1/profiles', {
        'data': {
            'type': 'profiles',
            'attributes': {'name': name, 'profileType': 'IOS_APP_STORE'},
            'relationships': {
                'bundleId': {'data': {'type': 'bundleIds', 'id': bundle['id']}},
                'certificates': {'data': [{'type': 'certificates', 'id': cert['id']}]},
            },
        }
    })
    out = Path(args.ausgabe)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(base64.b64decode(created['data']['attributes']['profileContent']))
    print(f'Profil „{name}“ angelegt: {out}')


# ---------------------------------------------------------------- store texts + screenshots

# ---------------------------------------------------------------- warten



def cmd_warten(args):
    app = require_app()
    deadline = time.time() + args.minuten * 60
    while True:
        builds = get(f"/v1/builds?filter[app]={app['id']}&filter[version]={args.build}&fields[builds]=processingState")['data']
        state = builds[0]['attributes']['processingState'] if builds else 'NOCH_NICHT_DA'
        print(f'Build {args.build}: {state}', flush=True)
        if state == 'VALID':
            return
        if state in ('FAILED', 'INVALID'):
            sys.exit(f'Apple hat Build {args.build} abgelehnt ({state}) – Details in App Store Connect.')
        if time.time() > deadline:
            sys.exit(f'Build {args.build} nach {args.minuten} min noch nicht verarbeitet.')


def cmd_app(_args):
    app = require_app()
    print(f"App: {app['attributes']['name']} (Apple-ID {app['id']})")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest='cmd', required=True)
    sub.add_parser('status')
    sub.add_parser('app')
    sub.add_parser('bundle').add_argument('--ausfuehren', action='store_true')
    p = sub.add_parser('profil')
    p.add_argument('--p12', required=True)
    p.add_argument('--ausgabe', required=True)
    p.add_argument('--ausfuehren', action='store_true')
    p = sub.add_parser('warten')
    p.add_argument('--build', required=True)
    p.add_argument('--minuten', type=int, default=45)
    args = parser.parse_args()
    {'status': cmd_status, 'app': cmd_app, 'bundle': cmd_bundle, 'profil': cmd_profil, 'warten': cmd_warten}[args.cmd](args)


if __name__ == '__main__':
    main()
