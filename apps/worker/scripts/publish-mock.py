#!/usr/bin/env python3
import argparse
import json
import subprocess
import sys
from pathlib import Path

DEFAULT_FILE = Path(__file__).resolve().parent.parent.parent / "scraper" / "data" / "2026-09-15T13-43-48_SP_5.json"
COMPOSE_FILE = Path(__file__).resolve().parent.parent.parent.parent / "infrastructure" / "docker-compose.yml"

def run_xadd(fields):
    cmd = [
        "docker", "compose", "-f", str(COMPOSE_FILE), "exec", "-T", "redis",
        "redis-cli", "XADD", "girorapido:events", "*"
    ] + fields
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"Erro ao publicar: {res.stderr.strip()}", file=sys.stderr)
        sys.exit(res.returncode)
    return res.stdout.strip()

def publish_observed(vehicle):
    fields = [
        "schemaVersion", "1",
        "provider", "webmotors",
        "type", "listing.observed",
        "externalId", str(vehicle["externalId"]),
        "observedAt", vehicle.get("seenAt") or "2026-10-09T13:00:00Z",
        "payload", json.dumps(vehicle)
    ]
    msg_id = run_xadd(fields)
    print(f"✓ [listing.observed] id={msg_id} | externalId={vehicle['externalId']} | {vehicle.get('brand')} {vehicle.get('model')} (R$ {vehicle.get('price')})")

def publish_alive(external_id, observed_at="2026-10-09T14:00:00Z"):
    fields = [
        "schemaVersion", "1",
        "provider", "webmotors",
        "type", "listing.alive",
        "externalId", str(external_id),
        "observedAt", observed_at
    ]
    msg_id = run_xadd(fields)
    print(f"✓ [listing.alive] id={msg_id} | externalId={external_id} | observedAt={observed_at}")

def publish_removed(external_id, observed_at="2026-10-09T15:00:00Z"):
    fields = [
        "schemaVersion", "1",
        "provider", "webmotors",
        "type", "listing.removed",
        "externalId", str(external_id),
        "observedAt", observed_at
    ]
    msg_id = run_xadd(fields)
    print(f"✓ [listing.removed -> SOLD] id={msg_id} | externalId={external_id} | observedAt={observed_at}")

def main():
    parser = argparse.ArgumentParser(description="Publica eventos mock no Redis Stream girorapido:events")
    parser.add_argument("--file", "-f", default=str(DEFAULT_FILE), help="Caminho do arquivo JSON com anúncios mock")
    parser.add_argument("--alive", help="Dispara listing.alive para o externalId informado")
    parser.add_argument("--remove", help="Dispara listing.removed (marca como SOLD) para o externalId informado")
    parser.add_argument("--change-price", nargs=2, metavar=("EXTERNAL_ID", "NEW_PRICE"), help="Atualiza preço do anúncio")
    args = parser.parse_args()

    if args.alive:
        publish_alive(args.alive)
        return

    if args.remove:
        publish_removed(args.remove)
        return

    if args.change_price:
        ext_id, new_price = args.change_price
        file_path = Path(args.file)
        with open(file_path, "r", encoding="utf-8") as f:
            vehicles = json.load(f)
        matched = next((v for v in vehicles if str(v.get("externalId")) == str(ext_id)), None)
        if not matched:
            matched = {
                "externalId": ext_id,
                "portal": "Webmotors",
                "brand": "FIAT",
                "model": "MOBI",
                "price": float(new_price),
                "location": "SP",
                "city": "São Paulo",
                "seenAt": "2026-10-09T16:00:00Z"
            }
        else:
            matched = dict(matched)
            matched["price"] = float(new_price)
            matched["seenAt"] = "2026-10-09T16:00:00Z"
        publish_observed(matched)
        return

    file_path = Path(args.file)
    if not file_path.exists():
        print(f"Arquivo não encontrado: {file_path}", file=sys.stderr)
        sys.exit(1)

    with open(file_path, "r", encoding="utf-8") as f:
        vehicles = json.load(f)

    print(f"Publicando {len(vehicles)} veículos do arquivo {file_path.name}...")
    for v in vehicles:
        publish_observed(v)
    print(f"\n✓ Todos os {len(vehicles)} veículos foram publicados no stream girorapido:events!")

if __name__ == "__main__":
    main()
