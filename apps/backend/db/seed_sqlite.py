"""
Gera e popula o banco SQLite (apps/backend/db/girorapido.db) a partir das mesmas
regras e modelos do seed.sql original, pronto para uso no Dashboard, Oportunidades
e no pipeline KDD / KNN / K-Means.
"""

from __future__ import annotations

import hashlib
import os
import re
import sqlite3
import statistics
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

DB_DIR = Path(__file__).resolve().parent
SCHEMA_PATH = DB_DIR / "schema.sql"
DB_PATH = DB_DIR / "girorapido.db"

# (normalized_model, estado, dias_base, ativos, vendas_7d, vendas_30d, preco_base)
SEED_MODELS = [
    # São Paulo
    ("FIAT STRADA", "SP", 9.80, 95, 85, 310, 92000.00),
    ("CHEVROLET ONIX", "SP", 11.20, 118, 105, 385, 72500.00),
    ("HYUNDAI HB20", "SP", 12.50, 108, 82, 305, 74000.00),
    ("VOLKSWAGEN POLO", "SP", 13.90, 87, 68, 250, 86000.00),
    ("FIAT MOBI", "SP", 14.20, 71, 54, 205, 56000.00),
    ("RENAULT KWID", "SP", 14.80, 62, 45, 170, 52000.00),
    ("VOLKSWAGEN GOL", "SP", 15.10, 80, 57, 230, 54000.00),
    ("CHEVROLET TRACKER", "SP", 16.30, 66, 52, 190, 112000.00),
    ("HYUNDAI CRETA", "SP", 17.00, 76, 54, 210, 118000.00),
    ("VOLKSWAGEN T-CROSS", "SP", 17.80, 81, 60, 225, 124000.00),
    ("JEEP COMPASS", "SP", 18.50, 61, 42, 165, 152000.00),
    ("JEEP RENEGADE", "SP", 19.10, 55, 39, 150, 104000.00),
    ("TOYOTA COROLLA CROSS", "SP", 19.70, 49, 33, 135, 168000.00),
    ("HONDA HR-V", "SP", 20.20, 53, 36, 140, 142000.00),
    ("NISSAN KICKS", "SP", 20.90, 47, 30, 125, 106000.00),
    ("FIAT PULSE", "SP", 21.40, 50, 33, 125, 98000.00),
    ("HONDA CIVIC", "SP", 22.80, 45, 27, 110, 120000.00),
    ("TOYOTA COROLLA", "SP", 23.50, 54, 36, 130, 130000.00),
    ("FIAT TORO", "SP", 24.10, 58, 39, 140, 138000.00),
    ("TOYOTA HILUX", "SP", 24.90, 67, 42, 160, 245000.00),
    ("CHEVROLET S10", "SP", 25.60, 48, 30, 110, 210000.00),
    ("FORD RANGER", "SP", 26.20, 40, 24, 95, 235000.00),
    ("VOLKSWAGEN NIVUS", "SP", 26.80, 52, 33, 120, 115000.00),
    ("PEUGEOT 208", "SP", 27.50, 36, 18, 80, 79000.00),
    ("CITROEN C3", "SP", 28.10, 32, 15, 70, 68000.00),
    ("RENAULT DUSTER", "SP", 29.00, 37, 18, 75, 95000.00),
    ("CHEVROLET SPIN", "SP", 29.80, 31, 15, 65, 88000.00),
    ("TOYOTA YARIS", "SP", 30.50, 35, 18, 70, 89000.00),
    ("HONDA CITY", "SP", 31.20, 39, 21, 80, 99000.00),
    ("HYUNDAI TUCSON", "SP", 32.00, 25, 12, 50, 82000.00),
    ("CHEVROLET MONTANA", "SP", 33.90, 28, 12, 55, 110000.00),
    ("VOLKSWAGEN SAVEIRO", "SP", 34.50, 40, 21, 75, 78000.00),
    ("BMW 320I", "SP", 36.50, 33, 15, 60, 285000.00),
    ("AUDI A3", "SP", 37.80, 26, 12, 45, 220000.00),
    ("MERCEDES-BENZ C180", "SP", 38.90, 22, 9, 35, 195000.00),
    ("VOLVO XC60", "SP", 39.50, 19, 9, 30, 310000.00),
    ("BYD SONG PLUS", "SP", 44.50, 32, 15, 45, 229000.00),
    ("BYD DOLPHIN", "SP", 45.20, 41, 18, 55, 149000.00),
    ("GWM HAVAL H6", "SP", 46.00, 28, 12, 35, 214000.00),
    ("KIA SPORTAGE", "SP", 48.00, 16, 6, 20, 175000.00),
    # Rio de Janeiro
    ("FIAT STRADA", "RJ", 10.50, 55, 45, 155, 91000.00),
    ("CHEVROLET ONIX", "RJ", 12.00, 66, 52, 180, 71500.00),
    ("HYUNDAI HB20", "RJ", 13.20, 59, 42, 140, 73000.00),
    ("VOLKSWAGEN POLO", "RJ", 15.00, 49, 32, 112, 85000.00),
    ("RENAULT KWID", "RJ", 15.80, 39, 25, 90, 51000.00),
    ("HONDA HR-V", "RJ", 18.00, 32, 20, 67, 140000.00),
    ("JEEP COMPASS", "RJ", 19.50, 37, 22, 77, 150000.00),
    ("VOLKSWAGEN T-CROSS", "RJ", 20.10, 40, 25, 80, 122000.00),
    ("HONDA CIVIC", "RJ", 21.50, 28, 15, 52, 118000.00),
    ("TOYOTA COROLLA", "RJ", 22.80, 33, 20, 62, 129000.00),
    ("FIAT TORO", "RJ", 24.00, 36, 24, 72, 136000.00),
    ("TOYOTA HILUX", "RJ", 25.50, 38, 24, 84, 242000.00),
    ("NISSAN KICKS", "RJ", 26.20, 25, 15, 57, 105000.00),
    ("CHEVROLET TRACKER", "RJ", 27.00, 31, 18, 63, 111000.00),
    ("HYUNDAI CRETA", "RJ", 28.50, 34, 21, 69, 116000.00),
    # Minas Gerais
    ("FIAT STRADA", "MG", 9.80, 42, 26, 96, 91000.00),
    ("CHEVROLET ONIX", "MG", 11.20, 51, 32, 110, 72500.00),
    ("HYUNDAI HB20", "MG", 12.50, 46, 26, 88, 74000.00),
    ("VOLKSWAGEN GOL", "MG", 15.10, 38, 18, 64, 54000.00),
    ("JEEP RENEGADE", "MG", 19.10, 28, 12, 42, 104000.00),
    ("HONDA CIVIC", "MG", 22.80, 24, 10, 32, 120000.00),
    ("TOYOTA COROLLA", "MG", 23.50, 29, 12, 38, 130000.00),
    # Bahia
    ("FIAT STRADA", "BA", 10.50, 35, 22, 80, 91000.00),
    ("CHEVROLET ONIX", "BA", 12.00, 41, 26, 92, 71500.00),
    ("HYUNDAI HB20", "BA", 13.20, 37, 22, 72, 73000.00),
    ("VOLKSWAGEN GOL", "BA", 15.10, 31, 14, 52, 54000.00),
    # Ceará
    ("FIAT STRADA", "CE", 10.80, 30, 18, 70, 91000.00),
    ("CHEVROLET ONIX", "CE", 12.30, 35, 22, 78, 71500.00),
    ("HYUNDAI HB20", "CE", 13.50, 32, 20, 68, 73000.00),
]

SEED_VERSIONS = {
    "FIAT STRADA": ["1.3 FIREFLY FLEX VOLCANO CD MANUAL", "1.4 MPI WORKING CS 8V FLEX 2P MANUAL"],
    "CHEVROLET ONIX": ["1.0 FLEX LT MANUAL", "1.0 TURBO FLEX PREMIER AUTOMÁTICO"],
    "HYUNDAI HB20": ["1.0 TGDI FLEX PLATINUM AUTOMÁTICO", "1.6 16V FLEX COMFORT PLUS AUTOMÁTICO"],
    "VOLKSWAGEN POLO": ["1.0 200 TSI HIGHLINE AUTOMÁTICO", "1.0 MPI TOTAL FLEX MANUAL"],
    "VOLKSWAGEN GOL": ["1.0 12V MPI TOTALFLEX TRENDLINE 4P MANUAL"],
    "RENAULT KWID": ["1.0 12V SCE FLEX ZEN MANUAL"],
    "HONDA HR-V": ["1.8 16V FLEX EX 4P AUTOMÁTICO"],
    "JEEP COMPASS": ["1.3 T270 TURBO FLEX LONGITUDE AT6", "2.0 16V FLEX LONGITUDE AUTOMÁTICO"],
    "HONDA CIVIC": ["2.0 16V FLEXONE EXL 4P CVT"],
    "TOYOTA COROLLA": ["2.0 VVT-IE FLEX XEI DIRECT SHIFT"],
    "FIAT TORO": ["1.3 TURBO 270 FLEX FREEDOM AT6", "2.4 16V MULTIAIR FLEX VOLCANO AT9"],
    "TOYOTA HILUX": ["2.8 D-4D TURBO DIESEL CD SRX 4X4 AUTOMÁTICO"],
    "NISSAN KICKS": ["1.6 16V FLEXSTART SENSE XTRONIC"],
    "BMW 320I": ["2.0 16V TURBO FLEX M SPORT AUTOMÁTICO"],
    "BYD DOLPHIN": ["ELÉTRICO GS"],
    "BYD SONG PLUS": ["1.5 DM-I HÍBRIDO AUTOMÁTICO"],
    "GWM HAVAL H6": ["1.5 HEV HÍBRIDO AUTOMÁTICO"],
}

CITIES_BY_STATE = {
    "SP": ["São Paulo", "Campinas", "Santos", "Ribeirão Preto", "Bauru", "Sorocaba"],
    "RJ": ["Rio de Janeiro", "Niterói", "Duque de Caxias", "Nova Iguaçu"],
    "MG": ["Belo Horizonte", "Contagem", "Betim", "Juiz de Fora"],
    "BA": ["Salvador", "Feira de Santana", "Vitória da Conquista"],
    "CE": ["Fortaleza", "Caucaia", "Maracanaú"],
}

NEIGHBORHOODS = ["Centro", "Jardim Paulista", "Vila Nova", "Jardim das Flores", "Parque Industrial"]
COLORS = ["BRANCO", "PRATA", "PRETO", "CINZA", "VERMELHO"]


def stable_hash_int(text: str) -> int:
    digest = hashlib.md5(text.encode("utf-8")).digest()
    return int.from_bytes(digest[:4], "big")


def hash_password(password: str) -> str:
    return hashlib.sha256(f"girorapido:{password}".encode("utf-8")).hexdigest()


def extract_engine(version: str | None) -> str | None:
    if not version:
        return None
    if "ELÉTRICO" in version.upper():
        return "ELETRICO"
    match = re.match(r"^\s*(\d{1,2}[.,]\d)", version)
    if match:
        return match.group(1).replace(",", ".")
    return None


def compute_median(values: list[float]) -> float | None:
    if not values:
        return None
    return round(float(statistics.median(values)), 2)


def compute_avg(values: list[float]) -> float | None:
    if not values:
        return None
    return round(sum(values) / len(values), 2)


def seed_database(db_path: Path = DB_PATH) -> dict[str, int]:
    if db_path.exists():
        db_path.unlink()

    conn = sqlite3.connect(str(db_path))
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = NORMAL")
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    conn.executescript(schema_sql)

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    current_year = now.year

    # 1. Usuários de demonstração (senha: admin1234)
    pw_hash = hash_password("admin1234")
    users = [
        ("a0000000-0000-0000-0000-000000000001", "admin@girorapido.com", pw_hash, "ADMIN", now_iso),
        ("a0000000-0000-0000-0000-000000000002", "user@girorapido.com", pw_hash, "USER", now_iso),
    ]
    conn.executemany(
        "INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
        users,
    )
    conn.execute(
        "INSERT INTO subscriptions (id, user_id, status, plan, current_period_end, source) VALUES (?, ?, ?, ?, ?, ?)",
        (
            "b0000000-0000-0000-0000-000000000002",
            "a0000000-0000-0000-0000-000000000002",
            "active",
            "ULTIMATE",
            (now + timedelta(days=365)).isoformat(),
            "LOCAL",
        ),
    )

    # 2. Catálogo de modelos
    seen_models = set()
    catalog_rows = []
    for norm_model, *_ in SEED_MODELS:
        if norm_model in seen_models:
            continue
        seen_models.add(norm_model)
        brand, model = norm_model.split(" ", 1)
        catalog_rows.append((brand, model, norm_model, now_iso))
    conn.executemany(
        "INSERT INTO vehicle_models (brand, model, normalized, created_at) VALUES (?, ?, ?, ?)",
        catalog_rows,
    )

    # 3. Geração dos anúncios (ACTIVE, SOLD 30d, OLD)
    listings_rows = []
    price_history_rows = []

    for norm_model, estado, dias, ativos, vendas_7d, vendas_30d, preco in SEED_MODELS:
        brand, model = norm_model.split(" ", 1)
        versions = SEED_VERSIONS.get(norm_model, ["1.6 FLEX AUTOMÁTICO", "1.0 FLEX MANUAL"])
        cities = CITIES_BY_STATE[estado]

        groups = [("A", ativos), ("S", vendas_30d), ("OLD", 2)]
        for kind, qty in groups:
            for i in range(1, qty + 1):
                ano = 2017 + (i % 7)
                fator_giro = (1.0 + (6 - (i % 7)) * 0.06) * (
                    1.0 + ((stable_hash_int(f"{norm_model}{estado}{i % 7}") % 41) - 20) / 100.0
                )
                fator_preco = 1.0 + ((stable_hash_int(f"{estado}{i % 7}{norm_model}") % 21) - 10) / 100.0
                ver = versions[i % len(versions)]
                engine = extract_engine(ver) or ("1.6" if i % 2 == 0 else "1.0")
                transmission = "MANUAL" if i % 3 == 0 else "AUTOMATICO"
                if "AUTOMÁTICO" in ver or "CVT" in ver or "AT6" in ver or "AT9" in ver or "XTRONIC" in ver or "SHIFT" in ver or "ELÉTRICO" in ver:
                    transmission = "AUTOMATICO"
                elif "MANUAL" in ver:
                    transmission = "MANUAL"

                cidade = None if kind == "OLD" else cities[i % len(cities)]
                price = round(preco * (0.85 + (ano - 2020) * 0.05) * fator_preco * (0.94 + (i % 5) * 0.03), 2)
                mileage = max(5000, (current_year - ano) * 12000 + (i % 5) * 3000)

                if kind == "A":
                    sold_dt = None
                    max_age = max(int(round(dias * fator_giro * 2.5)), 5)
                    lot_start = now - timedelta(days=1 + (i * 13) % max_age)
                    status = "ACTIVE"
                elif kind == "OLD":
                    sold_dt = now - timedelta(days=65 + i * 40)
                    lot_days = max(dias * fator_giro + (i * 37) % 11 - 3, 5.0)
                    lot_start = sold_dt - timedelta(days=lot_days)
                    status = "SOLD"
                else:
                    if i <= vendas_7d:
                        sold_dt = now - timedelta(hours=12 + ((i * 17) % 140))
                    else:
                        sold_dt = now - timedelta(days=8 + ((i - vendas_7d - 1) % 22))
                    lot_days = max(dias * fator_giro + (i * 37) % 11 - 3, 5.0)
                    lot_start = sold_dt - timedelta(days=lot_days)
                    status = "SOLD"

                published_at = None if (i % 5 == 0) else lot_start
                first_seen_at = lot_start if (i % 5 == 0) else lot_start + timedelta(hours=12 * (i % 2))
                last_seen_at = sold_dt if sold_dt is not None else now

                listing_id = str(uuid.uuid4())
                external_id = f"SEED-{kind}-{estado}-{norm_model}-{i}"
                fipe_pct = 88 + (i % 20)
                color = COLORS[i % len(COLORS)]
                store = f"Loja {estado}-{(i % 12) + 1}"

                listings_rows.append(
                    (
                        listing_id,
                        "Seed",
                        external_id,
                        brand,
                        model,
                        norm_model,
                        norm_model,
                        ano,
                        ver,
                        engine,
                        transmission,
                        estado,
                        cidade,
                        price,
                        mileage,
                        store,
                        None,
                        published_at.isoformat() if published_at else None,
                        first_seen_at.isoformat(),
                        last_seen_at.isoformat(),
                        status,
                        sold_dt.isoformat() if sold_dt else None,
                        0,
                        fipe_pct,
                        color,
                        0,
                    )
                )

                if stable_hash_int(external_id) % 3 == 0 and last_seen_at > first_seen_at:
                    initial_price = round(price * 1.05, 2)
                    reduced_at = first_seen_at + (last_seen_at - first_seen_at) / 2
                    price_history_rows.append((listing_id, initial_price, first_seen_at.isoformat()))
                    price_history_rows.append((listing_id, price, reduced_at.isoformat()))
                else:
                    price_history_rows.append((listing_id, price, first_seen_at.isoformat()))

    # 4. Casos-limite (para demonstrar a limpeza real na etapa 2 do KDD)
    edge_cases = [
        # Ghost: ativo não visto há 70 dias
        (
            "d0000000-0000-0000-0000-000000000001", "Seed", "EDGE-GHOST",
            "VOLKSWAGEN", "GOL", "VOLKSWAGEN GOL", "VOLKSWAGEN GOL", 2017,
            "1.0 12V MPI TOTALFLEX TRENDLINE 4P MANUAL", "1.0", "MANUAL", "SP", "Campinas",
            99000.00, 90000, "Loja Esquecida", None,
            (now - timedelta(days=120)).isoformat(), (now - timedelta(days=120)).isoformat(),
            (now - timedelta(days=70)).isoformat(), "ACTIVE", None, 1, 130, "BRANCO", 0,
        ),
        # Não classificado
        (
            "d0000000-0000-0000-0000-000000000002", "Seed", "EDGE-NAO-CLASS",
            None, None, "NAO_CLASSIFICADO", "carro top completo", 2019,
            None, None, None, "SP", "São Paulo",
            45000.00, 70000, "Particular", None,
            (now - timedelta(days=5)).isoformat(), (now - timedelta(days=5)).isoformat(),
            now_iso, "ACTIVE", None, 0, None, "PRATA", 0,
        ),
        # Sem ano-modelo
        (
            "d0000000-0000-0000-0000-000000000003", "Seed", "EDGE-SEM-ANO",
            "FIAT", "STRADA", "FIAT STRADA", "FIAT STRADA", None,
            "1.3 FIREFLY FLEX VOLCANO CD MANUAL", "1.3", "MANUAL", "SP", "São Paulo",
            88000.00, 30000, "Loja SP-1", None,
            (now - timedelta(days=6)).isoformat(), (now - timedelta(days=6)).isoformat(),
            now_iso, "ACTIVE", None, 0, 98, "BRANCO", 0,
        ),
        # Sem cidade
        (
            "d0000000-0000-0000-0000-000000000004", "Seed", "EDGE-SEM-CIDADE",
            "FIAT", "STRADA", "FIAT STRADA", "FIAT STRADA", 2022,
            "1.3 FIREFLY FLEX VOLCANO CD MANUAL", "1.3", "MANUAL", "SP", None,
            95000.00, 25000, "Loja SP-2", None,
            None, (now - timedelta(days=9)).isoformat(),
            now_iso, "ACTIVE", None, 0, 99, "PRATA", 0,
        ),
        # Outliers para o KDD detectar na etapa de limpeza
        (
            "d0000000-0000-0000-0000-000000000005", "Seed", "EDGE-OUTLIER-FEIRAO",
            "CHEVROLET", "ONIX", "CHEVROLET ONIX", "CHEVROLET ONIX", 2021,
            "1.0 TURBO FLEX PREMIER AUTOMÁTICO", "1.0", "AUTOMATICO", "SP", "São Paulo",
            75000.00, 32000, "Feirão Relâmpago", None,
            (now - timedelta(days=3)).isoformat(), (now - timedelta(days=3)).isoformat(),
            (now - timedelta(days=1)).isoformat(), "SOLD", (now - timedelta(days=1)).isoformat(), 0, 97, "PRETO", 0,
        ),
        (
            "d0000000-0000-0000-0000-000000000006", "Seed", "EDGE-OUTLIER-PRECO",
            "VOLKSWAGEN", "GOL", "VOLKSWAGEN GOL", "VOLKSWAGEN GOL", 2018,
            "1.0 12V MPI TOTALFLEX TRENDLINE 4P MANUAL", "1.0", "MANUAL", "SP", "São Paulo",
            980000.00, 50000, "Erro de Digitação", None,
            (now - timedelta(days=12)).isoformat(), (now - timedelta(days=12)).isoformat(),
            now_iso, "ACTIVE", None, 0, 1800, "BRANCO", 0,
        ),
        (
            "d0000000-0000-0000-0000-000000000007", "Seed", "EDGE-SEM-KM",
            "HYUNDAI", "HB20", "HYUNDAI HB20", "HYUNDAI HB20", 2020,
            "1.0 TGDI FLEX PLATINUM AUTOMÁTICO", "1.0", "AUTOMATICO", "RJ", "Rio de Janeiro",
            72000.00, None, "Loja RJ-1", None,
            (now - timedelta(days=10)).isoformat(), (now - timedelta(days=10)).isoformat(),
            now_iso, "ACTIVE", None, 0, 96, "CINZA", 0,
        ),
    ]
    listings_rows.extend(edge_cases)

    # 5. Exemplos detalhados (Webmotors)
    detailed = [
        (
            "b0000000-0000-0000-0000-000000000001", "webmotors", "WM-CIV-01",
            "HONDA", "CIVIC", "HONDA CIVIC", "HONDA CIVIC", 2021,
            "2.0 16V FLEXONE EXL 4P CVT", "2.0", "AUTOMATICO", "SP", "São Paulo",
            109000.00, 58000, "Particular - Zona Sul", "https://www.webmotors.com.br/comprar/honda/civic/1",
            (now - timedelta(days=10)).isoformat(), (now - timedelta(days=8)).isoformat(), now_iso,
            "ACTIVE", None, 0, 96, "PRATA", 0,
        ),
        (
            "b0000000-0000-0000-0000-000000000002", "webmotors", "WM-CIV-02",
            "HONDA", "CIVIC", "HONDA CIVIC", "HONDA CIVIC", 2021,
            "2.0 16V FLEXONE EXL 4P CVT", "2.0", "AUTOMATICO", "SP", "São Paulo",
            115900.00, 42000, "Daitan Honda Ibirapuera", "https://www.webmotors.com.br/comprar/honda/civic/2",
            (now - timedelta(days=15)).isoformat(), (now - timedelta(days=15)).isoformat(), now_iso,
            "ACTIVE", None, 0, 101, "PRETO", 0,
        ),
        (
            "b0000000-0000-0000-0000-000000000003", "webmotors", "WM-CIV-03",
            "HONDA", "CIVIC", "HONDA CIVIC", "HONDA CIVIC", 2021,
            "2.0 16V FLEXONE EXL 4P CVT", "2.0", "AUTOMATICO", "SP", "São Paulo",
            118500.00, 48000, "Honda Flora Morumbi", "https://www.webmotors.com.br/comprar/honda/civic/3",
            None, (now - timedelta(days=18)).isoformat(), now_iso,
            "ACTIVE", None, 0, 104, "BRANCO", 0,
        ),
        (
            "b0000000-0000-0000-0000-000000000010", "webmotors", "WM-COR-01",
            "TOYOTA", "COROLLA", "TOYOTA COROLLA", "TOYOTA COROLLA", 2022,
            "2.0 VVT-IE FLEX XEI DIRECT SHIFT", "2.0", "AUTOMATICO", "SP", "São Paulo",
            121500.00, 50000, "Collection Motors", "https://www.webmotors.com.br/comprar/toyota/corolla/1",
            (now - timedelta(days=9)).isoformat(), (now - timedelta(days=9)).isoformat(), now_iso,
            "ACTIVE", None, 0, 94, "CINZA", 0,
        ),
        (
            "b0000000-0000-0000-0000-000000000011", "webmotors", "WM-COR-02",
            "TOYOTA", "COROLLA", "TOYOTA COROLLA", "TOYOTA COROLLA", 2022,
            "2.0 VVT-IE FLEX XEI DIRECT SHIFT", "2.0", "AUTOMATICO", "SP", "São Paulo",
            128000.00, 38000, "Tsusho Toyota", "https://www.webmotors.com.br/comprar/toyota/corolla/2",
            (now - timedelta(days=14)).isoformat(), (now - timedelta(days=14)).isoformat(), now_iso,
            "ACTIVE", None, 0, 99, "BRANCO", 0,
        ),
        (
            "b0000000-0000-0000-0000-000000000020", "webmotors", "WM-ONX-01",
            "CHEVROLET", "ONIX", "CHEVROLET ONIX", "CHEVROLET ONIX", 2021,
            "1.0 FLEX LT MANUAL", "1.0", "MANUAL", "SP", "Campinas",
            69500.00, 47000, "Carrera Chevrolet", "https://www.webmotors.com.br/comprar/chevrolet/onix/1",
            (now - timedelta(days=7)).isoformat(), (now - timedelta(days=7)).isoformat(), now_iso,
            "ACTIVE", None, 0, 97, "VERMELHO", 0,
        ),
    ]
    listings_rows.extend(detailed)

    conn.executemany(
        """
        INSERT INTO listings (
            id, portal, external_id, brand, model, normalized_model, raw_model, vehicle_year,
            version, engine, transmission, state, city, price, mileage, store, original_url,
            published_at, first_seen_at, last_seen_at, status, sold_at, is_ghost,
            fipe_percent, color, is_auction
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        listings_rows,
    )
    conn.executemany(
        "INSERT INTO listing_price_history (listing_id, price, observed_at) VALUES (?, ?, ?)",
        price_history_rows,
    )

    # 6. Cálculo do read model `model_market_metrics` (7d e 30d; por cidade e UF inteira; por ano e todos os anos)
    buckets: dict[tuple[str, int, str, str, int], dict] = defaultdict(
        lambda: {
            "brand": "",
            "active_count": 0,
            "new_count": 0,
            "sold_count": 0,
            "days_on_lot": [],
            "stock_ages": [],
            "prices_active": [],
            "prices_sold": [],
        }
    )

    cutoff_30 = now - timedelta(days=30)
    cutoff_7 = now - timedelta(days=7)

    for row in listings_rows:
        (
            _id, _portal, _ext, brand, _mod, norm_model, _raw, year,
            _ver, _eng, _trans, state, city, price, _km, _store, _url,
            pub_iso, first_iso, _last_iso, status, sold_iso, is_ghost,
            _fipe, _color, is_auction,
        ) = row

        if is_ghost or norm_model == "NAO_CLASSIFICADO" or year is None or is_auction:
            continue
        if price > 600000:  # ignora erro de digitação nas métricas agregadas
            continue

        sold_dt = datetime.fromisoformat(sold_iso) if sold_iso else None
        if status != "ACTIVE" and (sold_dt is None or sold_dt < cutoff_30):
            continue

        pub_dt = datetime.fromisoformat(pub_iso) if pub_iso else None
        first_dt = datetime.fromisoformat(first_iso)
        lot_start = pub_dt or first_dt

        is_active = status == "ACTIVE"
        stock_age = max(0.0, (now - lot_start).total_seconds() / 86400.0)

        for period_days in (7, 30):
            cutoff = cutoff_7 if period_days == 7 else cutoff_30
            is_new = lot_start >= cutoff
            is_sold = (
                status == "SOLD"
                and sold_dt is not None
                and sold_dt >= cutoff
                and pub_dt is not None
                and (sold_dt - pub_dt).total_seconds() > 4 * 86400
            )
            days_on_lot = (sold_dt - pub_dt).total_seconds() / 86400.0 if (is_sold and sold_dt and pub_dt) else None

            keys = [
                (norm_model, year, state, "", period_days),
                (norm_model, 0, state, "", period_days),
            ]
            if city:
                keys.append((norm_model, year, state, city, period_days))
                keys.append((norm_model, 0, state, city, period_days))

            for key in keys:
                b = buckets[key]
                b["brand"] = brand or ""
                if is_active:
                    b["active_count"] += 1
                    b["stock_ages"].append(stock_age)
                    b["prices_active"].append(price)
                if is_new:
                    b["new_count"] += 1
                if is_sold and days_on_lot is not None:
                    b["sold_count"] += 1
                    b["days_on_lot"].append(days_on_lot)
                    b["prices_sold"].append(price)

    metrics_rows = []
    for (norm_model, year, state, city, period_days), b in buckets.items():
        if b["active_count"] == 0 and b["sold_count"] == 0:
            continue
        avg_days = compute_avg(b["days_on_lot"])
        med_days = compute_median(b["days_on_lot"])
        med_age = compute_median(b["stock_ages"])
        avg_pa = compute_avg(b["prices_active"])
        med_pa = compute_median(b["prices_active"])
        avg_ps = compute_avg(b["prices_sold"])
        med_ps = compute_median(b["prices_sold"])
        score = round(b["sold_count"] / ((avg_days or 0.0) + 5.0), 4) if b["sold_count"] > 0 and avg_days is not None else 0.0

        metrics_rows.append(
            (
                norm_model, year, state, city, period_days, b["brand"],
                b["active_count"], b["new_count"], b["sold_count"],
                avg_days, med_days, med_age,
                avg_pa, med_pa, avg_ps, med_ps,
                score, now_iso,
            )
        )

    conn.executemany(
        """
        INSERT INTO model_market_metrics (
            normalized_model, vehicle_year, state, city, period_days, brand,
            active_count, new_count, sold_count,
            avg_days_on_lot, median_days_on_lot, median_stock_age_days,
            avg_price_active, median_price_active, avg_price_sold, median_price_sold,
            ranking_score, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        metrics_rows,
    )

    # 7. Oportunidades de particular (Top 30 por UF em period_days=30, city='', vehicle_year>0)
    by_state: dict[str, list[tuple]] = defaultdict(list)
    for m in metrics_rows:
        norm_model, year, state, city, period_days, brand, *_rest = m
        med_ps = m[15]
        sold_cnt = m[8]
        score = m[16]
        if city == "" and period_days == 30 and year > 0 and med_ps is not None:
            by_state[state].append((score, norm_model, year, brand, med_ps, sold_cnt))

    targets_rows = []
    private_rows = []
    for state, rows_s in by_state.items():
        rows_s.sort(key=lambda x: (-x[0], x[1], x[2]))
        top30 = rows_s[:30]
        cities = CITIES_BY_STATE[state]
        for rank, (_score, norm_model, year, brand, med_ps, sold_cnt) in enumerate(top30, start=1):
            targets_rows.append((state, norm_model, year, rank, now_iso))
            limit_n = 5 if rank <= 2 else 3
            for n in range(1, limit_n + 1):
                desconto = 4 + (rank * 7 + n * 11) % 38
                cidade = cities[(rank + n) % len(cities)]
                bairro = NEIGHBORHOODS[(rank * n) % len(NEIGHBORHOODS)]
                p_price = round(med_ps * (1.0 - desconto / 100.0), 2)
                old_price = round(p_price * 1.05, 2) if n == 2 else None
                km = None if (n == 3 and rank % 5 == 0) else 30000 + rank * 1700 + n * 4100
                ref_km = None if (rank % 8 == 0) else 28000 + rank * 1500
                pub_dt = (now - timedelta(days=n + rank % 6 + 1)).isoformat() if (rank % 7 != 0) else None
                first_dt = (now - timedelta(days=n + rank % 6 + 10)).isoformat()
                last_dt = (now - timedelta(days=8)).isoformat() if n == 5 else (now - timedelta(hours=rank % 20)).isoformat()
                p_status = "REMOVED" if n == 4 else "ACTIVE"
                rem_dt = (now - timedelta(hours=1)).isoformat() if n == 4 else None
                trans = "Manual" if n == 1 else ("Automático" if n == 2 else None)
                short_name = norm_model.split(" ", 1)[1].title()

                private_rows.append(
                    (
                        str(uuid.uuid4()),
                        f"seed-{state}-{rank}-{n}",
                        brand,
                        norm_model,
                        year,
                        f"{short_name} 1.0 Flex 12V 5P",
                        "1.0",
                        trans,
                        state,
                        cidade,
                        bairro,
                        p_price,
                        old_price,
                        km,
                        f"https://www.olx.com.br/seed/{state.lower()}-{rank}-{n}",
                        pub_dt,
                        first_dt,
                        last_dt,
                        p_status,
                        rem_dt,
                        med_ps,
                        3 if (rank % 9 == 0) else max(sold_cnt, 5),
                        ref_km,
                        "Branco",
                        1 if (rank % 11 == 0) else 0,
                        1 if (rank % 4 != 0) else 0,
                    )
                )

    conn.executemany(
        "INSERT INTO private_targets (state, normalized_model, vehicle_year, rank, selected_at) VALUES (?, ?, ?, ?, ?)",
        targets_rows,
    )
    conn.executemany(
        """
        INSERT INTO private_listings (
            id, external_id, brand, normalized_model, vehicle_year, version, engine, transmission,
            state, city, neighborhood, price, old_price, mileage, original_url,
            published_at, first_seen_at, last_seen_at, status, removed_at,
            reference_price, reference_count, reference_mileage, color, has_auction, is_settled
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        private_rows,
    )

    conn.commit()
    conn.close()

    return {
        "listings": len(listings_rows),
        "metrics": len(metrics_rows),
        "private_targets": len(targets_rows),
        "private_listings": len(private_rows),
    }


if __name__ == "__main__":
    stats = seed_database()
    print(f"SQLite seed concluído em {DB_PATH}: {stats}")
