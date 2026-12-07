"""
Servidor HTTP do GiroRápido (Python 3.11 + SQLite + Motor KDD/KNN/K-Means).

Zero dependências externas: usa apenas a biblioteca padrão do Python.
Sobe na porta 8080 e atende todas as rotas usadas pelo frontend React (/auth,
/billing, /ranking) além das rotas de Mineração de Dados (/mining/*).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import sqlite3
import time
import uuid
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from db.seed_sqlite import DB_PATH, hash_password, seed_database
from kdd_engine import KDDEngine

APP_DIR = Path(__file__).resolve().parent
FRONTEND_DIST = APP_DIR.parent / "frontend" / "dist"
JWT_SECRET = os.environ.get("SPRING_JWT_SECRET", "girorapido-local-kdd-secret-key")
HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8080"))

if not DB_PATH.exists():
    print("Banco SQLite não encontrado. Gerando base inicial a partir do seed...")
    seed_database(DB_PATH)

kdd_engine = KDDEngine(DB_PATH)


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def create_jwt(user_id: str, email: str, role: str) -> str:
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    now_ts = int(time.time())
    payload = _b64url(
        json.dumps(
            {
                "sub": user_id,
                "email": email,
                "role": role,
                "iat": now_ts,
                "exp": now_ts + 86400,
            }
        ).encode("utf-8")
    )
    sig = hmac.new(JWT_SECRET.encode("utf-8"), f"{header}.{payload}".encode("utf-8"), hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url(sig)}"


def decode_jwt(token: str) -> dict[str, Any] | None:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header_b, payload_b, sig_b = parts
        expected_sig = _b64url(
            hmac.new(JWT_SECRET.encode("utf-8"), f"{header_b}.{payload_b}".encode("utf-8"), hashlib.sha256).digest()
        )
        if not hmac.compare_digest(sig_b, expected_sig):
            return None
        padded = payload_b + "=" * (-len(payload_b) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("exp", 0) < time.time():
            return None
        return payload
    except Exception:
        return None


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def _q_str(params: dict[str, list[str]], name: str, default: str = "") -> str:
    vals = params.get(name)
    return vals[0].strip() if vals and vals[0] is not None else default


def _q_int(params: dict[str, list[str]], name: str, default: int | None = None) -> int | None:
    raw = _q_str(params, name, "")
    if not raw:
        return default
    return int(float(raw))


def _q_float(params: dict[str, list[str]], name: str, default: float | None = None) -> float | None:
    raw = _q_str(params, name, "")
    if not raw:
        return default
    return float(raw)


def _q_bool(params: dict[str, list[str]], name: str, default: bool = False) -> bool:
    raw = _q_str(params, name, "").lower()
    if not raw:
        return default
    return raw in ("1", "true", "yes", "sim")


def _period_days(period_str: str) -> int:
    return 7 if period_str == "LAST_7_DAYS" else 30


def _build_metric_where(params: dict[str, list[str]]) -> tuple[str, list[Any]]:
    region = _q_str(params, "region", "SP").upper()
    city = _q_str(params, "city", "")
    period = _period_days(_q_str(params, "period", "LAST_30_DAYS"))
    level = _q_str(params, "level", "year").lower()
    brand = _q_str(params, "brand", "").upper()
    search = _q_str(params, "search", "").upper()
    min_days = _q_float(params, "minDays")
    max_days = _q_float(params, "maxDays")
    min_price = _q_float(params, "minPrice")
    max_price = _q_float(params, "maxPrice")
    min_year = _q_int(params, "minYear")
    max_year = _q_int(params, "maxYear")
    min_sales = _q_int(params, "minSales")

    clauses = ["state = ?", "city = ?", "period_days = ?"]
    args: list[Any] = [region, city, period]

    if level == "model":
        clauses.append("vehicle_year = 0")
    else:
        clauses.append("vehicle_year > 0")
        if min_year is not None:
            clauses.append("vehicle_year >= ?")
            args.append(min_year)
        if max_year is not None:
            clauses.append("vehicle_year <= ?")
            args.append(max_year)

    if brand:
        clauses.append("UPPER(brand) = ?")
        args.append(brand)
    if search:
        clauses.append(
            "(UPPER(normalized_model) LIKE ? OR UPPER(normalized_model || ' ' || CAST(vehicle_year AS TEXT)) LIKE ?)"
        )
        like = f"%{search}%"
        args.extend([like, like])
    if min_days is not None:
        clauses.append("median_days_on_lot >= ?")
        args.append(min_days)
    if max_days is not None:
        clauses.append("median_days_on_lot <= ?")
        args.append(max_days)
    if min_price is not None:
        clauses.append("median_price_active >= ?")
        args.append(min_price)
    if max_price is not None:
        clauses.append("median_price_active <= ?")
        args.append(max_price)
    if min_sales is not None:
        clauses.append("sold_count >= ?")
        args.append(min_sales)

    return " AND ".join(clauses), args


class GiroHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # Log compacto no terminal
        print(f"[API] {self.address_string()} - {format % args}")

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_json(self, status: int, data: Any) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw else {}

    def _current_user(self) -> dict[str, Any] | None:
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            return decode_jwt(auth[7:].strip())
        return None

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            if path == "/auth/login":
                self._handle_login()
            elif path == "/auth/register":
                self._handle_register()
            elif path == "/billing/checkout":
                self._handle_local_checkout()
            elif path in ("/billing/portal", "/billing/upgrade", "/billing/resubscribe"):
                self._send_json(200, {"url": "/dashboard"})
            elif path == "/mining/similar":
                body = self._read_json_body()
                self._handle_mining_similar_post(body)
            elif path == "/mining/tree-predict":
                body = self._read_json_body()
                self._handle_mining_tree_predict(body)
            elif path == "/mining/refresh":
                kdd_engine.refresh()
                self._send_json(200, {"status": "ok", "kddStats": kdd_engine.kdd_stats})
            else:
                self._send_json(404, {"error": f"Rota não encontrada: {path}"})
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        params = parse_qs(parsed.query)
        try:
            if path == "/actuator/health" or path == "/health":
                self._send_json(200, {"status": "UP", "database": "sqlite", "records": len(kdd_engine.records)})
            elif path == "/billing/subscription":
                self._send_json(
                    200,
                    {
                        "status": "active",
                        "canResubscribe": False,
                        "currentPeriodEnd": (datetime.now(timezone.utc) + timedelta(days=365)).isoformat(),
                        "plan": "ULTIMATE",
                        "opportunities": True,
                    },
                )
            elif path == "/billing/checkout-status":
                self._send_json(200, {"ready": True})
            elif path == "/ranking":
                self._handle_ranking(params)
            elif path == "/ranking/overview":
                self._handle_ranking_overview(params)
            elif path == "/ranking/details":
                self._handle_ranking_details(params)
            elif path == "/ranking/cities":
                self._handle_ranking_cities(params)
            elif path == "/ranking/brands":
                self._handle_ranking_brands(params)
            elif path == "/ranking/opportunities":
                self._handle_opportunities(params)
            elif path == "/ranking/opportunities/models":
                self._handle_opportunity_models(params)
            elif path == "/ranking/opportunities/cities":
                self._handle_opportunity_cities(params)
            elif path == "/ranking/opportunities/brands":
                self._handle_opportunity_brands(params)
            elif path == "/mining/options":
                self._send_json(200, kdd_engine.get_options())
            elif path == "/mining/similar":
                self._handle_mining_similar_get(params)
            elif path == "/mining/clusters":
                self._handle_mining_clusters(params)
            elif path == "/mining/apriori":
                self._handle_mining_apriori(params)
            elif path == "/mining/tree":
                self._handle_mining_tree(params)
            elif path == "/mining/evaluation":
                self._send_json(200, kdd_engine.evaluate_knn())
            else:
                self._serve_static_or_404(path)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})

    # ── Auth & Demo ──────────────────────────────────────────────

    def _handle_login(self) -> None:
        body = self._read_json_body()
        email = (body.get("email") or "").strip().lower()
        password = body.get("password") or ""
        if not email or not password:
            self._send_json(400, {"error": "Informe e-mail e senha."})
            return

        conn = get_conn()
        row = conn.execute("SELECT id, email, password_hash, role FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        conn.close()
        if not row or row["password_hash"] != hash_password(password):
            self._send_json(401, {"error": "Credenciais inválidas."})
            return

        token = create_jwt(row["id"], row["email"], row["role"])
        self._send_json(200, {"token": token})

    def _handle_register(self) -> None:
        body = self._read_json_body()
        email = (body.get("email") or "").strip().lower()
        password = body.get("password") or ""
        if not email or len(password) < 4:
            self._send_json(400, {"error": "E-mail válido e senha com 4+ caracteres são obrigatórios."})
            return

        conn = get_conn()
        existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        if existing:
            conn.close()
            self._send_json(409, {"error": "E-mail já cadastrado."})
            return

        user_id = str(uuid.uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, email, hash_password(password), "USER", now_iso),
        )
        conn.execute(
            "INSERT INTO subscriptions (id, user_id, status, plan, current_period_end, source) VALUES (?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), user_id, "active", "ULTIMATE", (datetime.now(timezone.utc) + timedelta(days=365)).isoformat(), "LOCAL"),
        )
        conn.commit()
        conn.close()
        token = create_jwt(user_id, email, "USER")
        self._send_json(200, {"token": token})

    def _handle_local_checkout(self) -> None:
        body = self._read_json_body()
        email = (body.get("email") or "").strip().lower()
        password = body.get("password") or ""
        if email and password:
            conn = get_conn()
            existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
            if not existing:
                user_id = str(uuid.uuid4())
                now_iso = datetime.now(timezone.utc).isoformat()
                conn.execute(
                    "INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
                    (user_id, email, hash_password(password), "USER", now_iso),
                )
                conn.execute(
                    "INSERT INTO subscriptions (id, user_id, status, plan, current_period_end, source) VALUES (?, ?, ?, ?, ?, ?)",
                    (str(uuid.uuid4()), user_id, "active", "ULTIMATE", (datetime.now(timezone.utc) + timedelta(days=365)).isoformat(), "LOCAL"),
                )
                conn.commit()
            conn.close()
        self._send_json(200, {"url": "/checkout/sucesso?session_id=local-demo"})

    # ── Ranking Endpoints ────────────────────────────────────────

    def _handle_ranking(self, params: dict[str, list[str]]) -> None:
        where_sql, args = _build_metric_where(params)
        page = max(0, _q_int(params, "page", 0) or 0)
        size = min(100, max(1, _q_int(params, "size", 20) or 20))
        sort_by = _q_str(params, "sortBy", "score").lower()
        sort_dir = _q_str(params, "sortDirection", "").upper()
        if sort_dir not in ("ASC", "DESC"):
            sort_dir = "DESC" if sort_by == "score" else "ASC"

        col_map = {
            "score": "ranking_score",
            "days": "median_days_on_lot",
            "price": "median_price_active",
            "sales": "sold_count",
            "new": "new_count",
            "stock": "active_count",
            "age": "median_stock_age_days",
            "model": "normalized_model",
            "year": "vehicle_year",
        }
        order_col = col_map.get(sort_by, "ranking_score")
        null_order = f"({order_col} IS NULL) ASC, {order_col} {sort_dir}"

        conn = get_conn()
        total = conn.execute(f"SELECT COUNT(*) FROM model_market_metrics WHERE {where_sql}", args).fetchone()[0]
        rows = conn.execute(
            f"""
            SELECT normalized_model, vehicle_year, brand, median_days_on_lot,
                   median_price_active, sold_count, new_count, active_count,
                   median_stock_age_days, ranking_score
              FROM model_market_metrics
             WHERE {where_sql}
             ORDER BY {null_order}, normalized_model ASC, vehicle_year ASC
             LIMIT ? OFFSET ?
            """,
            [*args, size, page * size],
        ).fetchall()
        conn.close()

        content = [
            {
                "position": page * size + idx + 1,
                "normalizedModel": r["normalized_model"],
                "vehicleYear": r["vehicle_year"],
                "brand": r["brand"],
                "medianDaysOnLot": r["median_days_on_lot"],
                "medianPriceActive": r["median_price_active"],
                "soldCount": r["sold_count"],
                "newCount": r["new_count"],
                "activeCount": r["active_count"],
                "medianStockAgeDays": r["median_stock_age_days"],
                "rankingScore": r["ranking_score"],
            }
            for idx, r in enumerate(rows)
        ]
        total_pages = (total + size - 1) // size if total > 0 else 0
        self._send_json(
            200,
            {
                "content": content,
                "page": page,
                "size": size,
                "totalElements": total,
                "totalPages": total_pages,
            },
        )

    def _handle_ranking_overview(self, params: dict[str, list[str]]) -> None:
        where_sql, args = _build_metric_where(params)
        conn = get_conn()
        tot = conn.execute(
            f"""
            SELECT COUNT(*) AS row_count,
                   COALESCE(SUM(active_count), 0) AS active_count,
                   COALESCE(SUM(new_count), 0) AS new_count,
                   COALESCE(SUM(sold_count), 0) AS sold_count,
                   COALESCE(SUM(COALESCE(avg_days_on_lot, 0) * sold_count), 0) AS days_times_sold,
                   COALESCE(SUM(COALESCE(avg_price_active, 0) * active_count), 0) AS price_times_stock
              FROM model_market_metrics
             WHERE {where_sql}
            """,
            args,
        ).fetchone()
        matrix_rows = conn.execute(
            f"""
            SELECT normalized_model, vehicle_year, median_days_on_lot, median_price_active, sold_count
              FROM model_market_metrics
             WHERE {where_sql}
               AND sold_count > 0 AND median_price_active IS NOT NULL AND median_days_on_lot IS NOT NULL
             ORDER BY ranking_score DESC, normalized_model ASC, vehicle_year ASC
             LIMIT 50
            """,
            args,
        ).fetchall()
        conn.close()

        sold = int(tot["sold_count"])
        active = int(tot["active_count"])
        matrix = [
            {
                "normalizedModel": r["normalized_model"],
                "vehicleYear": r["vehicle_year"],
                "medianDaysOnLot": r["median_days_on_lot"],
                "medianPriceActive": r["median_price_active"],
                "soldCount": r["sold_count"],
            }
            for r in matrix_rows
        ]
        self._send_json(
            200,
            {
                "rowCount": int(tot["row_count"]),
                "activeCount": active,
                "newCount": int(tot["new_count"]),
                "soldCount": sold,
                "weightedAvgDaysOnLot": round(tot["days_times_sold"] / sold, 2) if sold > 0 else None,
                "weightedAvgPriceActive": round(tot["price_times_stock"] / active, 2) if active > 0 else None,
                "top": matrix[0] if matrix else None,
                "matrix": matrix,
            },
        )

    def _handle_ranking_details(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        model = _q_str(params, "model")
        year = _q_int(params, "year", 0) or 0
        city = _q_str(params, "city", "")
        period = _period_days(_q_str(params, "period", "LAST_30_DAYS"))

        conn = get_conn()
        m = conn.execute(
            """
            SELECT * FROM model_market_metrics
             WHERE normalized_model = ? AND vehicle_year = ? AND state = ? AND city = ? AND period_days = ?
            """,
            (model, year, region, city, period),
        ).fetchone()
        if not m:
            conn.close()
            self._send_json(404, {"error": "Linha do ranking não encontrada."})
            return

        detail_where = ["normalized_model = ?", "state = ?", "status = 'ACTIVE'", "is_ghost = 0", "price < 600000"]
        d_args: list[Any] = [model, region]
        if year != 0:
            detail_where.append("vehicle_year = ?")
            d_args.append(year)
        if city:
            detail_where.append("city = ?")
            d_args.append(city)
        dw = " AND ".join(detail_where)

        pr = conn.execute(f"SELECT MIN(price) AS min_p, MAX(price) AS max_p, COUNT(*) AS cnt FROM listings WHERE {dw}", d_args).fetchone()
        listings_rows = conn.execute(
            f"""
            SELECT store, price, mileage, vehicle_year, version, engine, transmission, city,
                   COALESCE(published_at, first_seen_at) AS lot_start, original_url
              FROM listings
             WHERE {dw}
             ORDER BY price ASC
             LIMIT 50
            """,
            d_args,
        ).fetchall()
        other_years = conn.execute(
            """
            SELECT vehicle_year, median_price_active, median_days_on_lot, sold_count, active_count
              FROM model_market_metrics
             WHERE normalized_model = ? AND state = ? AND city = ? AND period_days = ? AND vehicle_year <> 0
             ORDER BY vehicle_year ASC
            """,
            (model, region, city, period),
        ).fetchall()
        conn.close()

        now = datetime.now(timezone.utc)
        listings = []
        for l in listings_rows:
            lot_start = datetime.fromisoformat(l["lot_start"])
            days_old = max(0, int((now - lot_start).total_seconds() // 86400))
            listings.append(
                {
                    "store": l["store"],
                    "price": l["price"],
                    "mileage": l["mileage"],
                    "vehicleYear": l["vehicle_year"],
                    "version": l["version"],
                    "engine": l["engine"],
                    "transmission": l["transmission"],
                    "city": l["city"],
                    "daysOnLot": days_old,
                    "originalUrl": l["original_url"],
                }
            )

        self._send_json(
            200,
            {
                "normalizedModel": model,
                "vehicleYear": year,
                "metrics": {
                    "brand": m["brand"],
                    "activeCount": m["active_count"],
                    "newCount": m["new_count"],
                    "soldCount": m["sold_count"],
                    "avgDaysOnLot": m["avg_days_on_lot"],
                    "medianDaysOnLot": m["median_days_on_lot"],
                    "medianStockAgeDays": m["median_stock_age_days"],
                    "avgPriceActive": m["avg_price_active"],
                    "medianPriceActive": m["median_price_active"],
                    "avgPriceSold": m["avg_price_sold"],
                    "medianPriceSold": m["median_price_sold"],
                    "rankingScore": m["ranking_score"],
                    "updatedAt": m["updated_at"],
                },
                "priceRange": {"min": pr["min_p"], "max": pr["max_p"]},
                "listingsTotal": pr["cnt"],
                "listings": listings,
                "otherYears": [
                    {
                        "vehicleYear": oy["vehicle_year"],
                        "medianPriceActive": oy["median_price_active"],
                        "medianDaysOnLot": oy["median_days_on_lot"],
                        "soldCount": oy["sold_count"],
                        "activeCount": oy["active_count"],
                    }
                    for oy in other_years
                    if oy["vehicle_year"] != year
                ],
            },
        )

    def _handle_ranking_cities(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        conn = get_conn()
        rows = conn.execute(
            "SELECT DISTINCT city FROM model_market_metrics WHERE state = ? AND city <> '' ORDER BY city",
            (region,),
        ).fetchall()
        conn.close()
        self._send_json(200, [r["city"] for r in rows])

    def _handle_ranking_brands(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        conn = get_conn()
        rows = conn.execute(
            "SELECT DISTINCT brand FROM model_market_metrics WHERE state = ? ORDER BY brand",
            (region,),
        ).fetchall()
        conn.close()
        self._send_json(200, [r["brand"] for r in rows])

    # ── Opportunities Endpoints ──────────────────────────────────

    def _handle_opportunities(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        city = _q_str(params, "city", "")
        brand = _q_str(params, "brand", "").upper()
        search = _q_str(params, "search", "").upper()
        model = _q_str(params, "model", "")
        year = _q_int(params, "year")
        page = max(0, _q_int(params, "page", 0) or 0)
        size = min(100, max(1, _q_int(params, "size", 20) or 20))
        min_last_seen = (datetime.now(timezone.utc) - timedelta(hours=96)).isoformat()

        conn = get_conn()
        has_targets = conn.execute("SELECT 1 FROM private_targets WHERE state = ? LIMIT 1", (region,)).fetchone() is not None

        clauses = [
            "p.status = 'ACTIVE'",
            "p.state = ?",
            "p.last_seen_at >= ?",
            "p.reference_price > 0",
            "EXISTS (SELECT 1 FROM private_targets t WHERE t.state = p.state AND t.normalized_model = p.normalized_model AND t.vehicle_year = p.vehicle_year)",
        ]
        args: list[Any] = [region, min_last_seen]

        if model and year is not None:
            clauses.append("p.normalized_model = ? AND p.vehicle_year = ?")
            args.extend([model, year])
        else:
            clauses.append("p.price <= p.reference_price * 0.90")
            if brand:
                clauses.append("UPPER(p.brand) = ?")
                args.append(brand)
            if search:
                clauses.append("UPPER(p.normalized_model || ' ' || CAST(p.vehicle_year AS TEXT)) LIKE ?")
                args.append(f"%{search}%")

        if city:
            clauses.append("p.city = ?")
            args.append(city)

        where_sql = " AND ".join(clauses)
        total = conn.execute(f"SELECT COUNT(*) FROM private_listings p WHERE {where_sql}", args).fetchone()[0]
        rows = conn.execute(
            f"""
            SELECT p.*, t.rank AS target_rank,
                   (SELECT m.median_days_on_lot FROM model_market_metrics m
                     WHERE m.state = p.state AND m.city = '' AND m.period_days = 30
                       AND m.normalized_model = p.normalized_model AND m.vehicle_year = p.vehicle_year
                     LIMIT 1) AS median_days
              FROM private_listings p
              LEFT JOIN private_targets t
                ON t.state = p.state AND t.normalized_model = p.normalized_model AND t.vehicle_year = p.vehicle_year
             WHERE {where_sql}
             ORDER BY (p.reference_price - p.price) DESC, p.external_id ASC
             LIMIT ? OFFSET ?
            """,
            [*args, size, page * size],
        ).fetchall()
        conn.close()

        content = []
        for r in rows:
            ref_p = float(r["reference_price"])
            price = float(r["price"])
            margin_val = round(ref_p - price, 2)
            margin_pct = round((margin_val / ref_p) * 100.0, 1) if ref_p > 0 else 0.0
            content.append(
                {
                    "externalId": r["external_id"],
                    "brand": r["brand"],
                    "normalizedModel": r["normalized_model"],
                    "vehicleYear": r["vehicle_year"],
                    "version": r["version"],
                    "price": price,
                    "oldPrice": r["old_price"],
                    "referencePrice": ref_p,
                    "marginValue": margin_val,
                    "marginPercent": margin_pct,
                    "verify": margin_pct >= 35.0,
                    "mileage": r["mileage"],
                    "referenceMileage": r["reference_mileage"],
                    "city": r["city"],
                    "neighborhood": r["neighborhood"],
                    "state": r["state"],
                    "publishedAt": r["published_at"],
                    "firstSeenAt": r["first_seen_at"],
                    "lastSeenAt": r["last_seen_at"],
                    "imageUrl": None,
                    "hasAuction": bool(r["has_auction"]),
                    "isSettled": bool(r["is_settled"]),
                    "medianDaysOnLot": r["median_days"],
                    "rank": r["target_rank"],
                    "url": r["original_url"],
                }
            )

        total_pages = (total + size - 1) // size if total > 0 else 0
        self._send_json(
            200,
            {
                "content": content,
                "page": page,
                "size": size,
                "totalElements": total,
                "totalPages": total_pages,
                "covered": has_targets,
            },
        )

    def _handle_opportunity_models(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        city = _q_str(params, "city", "")
        min_last_seen = (datetime.now(timezone.utc) - timedelta(hours=96)).isoformat()

        conn = get_conn()
        targets = conn.execute(
            "SELECT normalized_model, vehicle_year, rank FROM private_targets WHERE state = ? ORDER BY rank ASC",
            (region,),
        ).fetchall()

        city_clause = "AND city = ?" if city else ""
        city_args = [city] if city else []
        stats_rows = conn.execute(
            f"""
            SELECT normalized_model, vehicle_year, COUNT(*) AS cnt, MAX(reference_price - price) AS best_margin
              FROM private_listings
             WHERE status = 'ACTIVE' AND state = ? AND last_seen_at >= ? AND reference_price > 0
               AND price <= reference_price * 0.90 {city_clause}
             GROUP BY normalized_model, vehicle_year
            """,
            [region, min_last_seen, *city_args],
        ).fetchall()
        stats_map = {(r["normalized_model"], r["vehicle_year"]): r for r in stats_rows}

        days_rows = conn.execute(
            """
            SELECT normalized_model, vehicle_year, median_days_on_lot
              FROM model_market_metrics
             WHERE state = ? AND city = '' AND period_days = 30 AND median_days_on_lot IS NOT NULL
            """,
            (region,),
        ).fetchall()
        days_map = {(r["normalized_model"], r["vehicle_year"]): r["median_days_on_lot"] for r in days_rows}
        conn.close()

        res = []
        for t in targets:
            key = (t["normalized_model"], t["vehicle_year"])
            st = stats_map.get(key)
            res.append(
                {
                    "normalizedModel": t["normalized_model"],
                    "vehicleYear": t["vehicle_year"],
                    "rank": t["rank"],
                    "medianDaysOnLot": days_map.get(key),
                    "opportunityCount": int(st["cnt"]) if st else 0,
                    "bestMargin": round(float(st["best_margin"]), 2) if st else None,
                    "noReference": False,
                }
            )
        self._send_json(200, res)

    def _handle_opportunity_cities(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        min_last_seen = (datetime.now(timezone.utc) - timedelta(hours=96)).isoformat()
        conn = get_conn()
        rows = conn.execute(
            """
            SELECT DISTINCT city FROM private_listings
             WHERE status = 'ACTIVE' AND state = ? AND last_seen_at >= ?
               AND reference_price > 0 AND price <= reference_price * 0.90 AND city IS NOT NULL
             ORDER BY city
            """,
            (region, min_last_seen),
        ).fetchall()
        conn.close()
        self._send_json(200, [r["city"] for r in rows])

    def _handle_opportunity_brands(self, params: dict[str, list[str]]) -> None:
        region = _q_str(params, "region", "SP").upper()
        min_last_seen = (datetime.now(timezone.utc) - timedelta(hours=96)).isoformat()
        conn = get_conn()
        rows = conn.execute(
            """
            SELECT DISTINCT brand FROM private_listings
             WHERE status = 'ACTIVE' AND state = ? AND last_seen_at >= ?
               AND reference_price > 0 AND price <= reference_price * 0.90
             ORDER BY brand
            """,
            (region, min_last_seen),
        ).fetchall()
        conn.close()
        self._send_json(200, [r["brand"] for r in rows])

    # ── KDD / KNN / K-Means Mining Endpoints ─────────────────────

    def _handle_mining_similar_get(self, params: dict[str, list[str]]) -> None:
        weights = {
            "price": _q_float(params, "wPrice", 1.0) or 1.0,
            "year": _q_float(params, "wYear", 0.85) or 0.85,
            "mileage": _q_float(params, "wMileage", 0.70) or 0.70,
            "giro": _q_float(params, "wGiro", 0.45) or 0.45,
            "transmission": _q_float(params, "wTransmission", 0.35) or 0.35,
            "state": _q_float(params, "wState", 0.20) or 0.20,
        }
        raw_cluster = _q_str(params, "clusterFilter", "")
        cluster_filter = int(raw_cluster) if raw_cluster.isdigit() else None
        res = kdd_engine.find_similar(
            source_model=_q_str(params, "sourceModel") or None,
            source_year=_q_int(params, "sourceYear"),
            source_state=_q_str(params, "sourceState") or None,
            price=_q_float(params, "price"),
            year=_q_int(params, "year"),
            mileage=_q_int(params, "mileage"),
            transmission=_q_str(params, "transmission") or None,
            target_state=_q_str(params, "targetState") or None,
            expected_days=_q_float(params, "expectedDays"),
            k=_q_int(params, "k", 8) or 8,
            mode=_q_str(params, "mode", "all"),
            state_filter=_q_str(params, "stateFilter", ""),
            status_filter=_q_str(params, "statusFilter", "ALL"),
            diverse_models=_q_bool(params, "diverseModels", True),
            cluster_filter=cluster_filter,
            cluster_k=_q_int(params, "clusterK", 4) or 4,
            weights=weights,
        )
        self._send_json(200, res)

    def _handle_mining_similar_post(self, body: dict[str, Any]) -> None:
        raw_cluster = body.get("clusterFilter")
        cluster_filter = int(raw_cluster) if raw_cluster is not None and raw_cluster != "" else None
        res = kdd_engine.find_similar(
            source_model=body.get("sourceModel"),
            source_year=body.get("sourceYear"),
            source_state=body.get("sourceState"),
            price=body.get("price"),
            year=body.get("year"),
            mileage=body.get("mileage"),
            transmission=body.get("transmission"),
            target_state=body.get("targetState"),
            expected_days=body.get("expectedDays"),
            k=int(body.get("k", 8)),
            mode=body.get("mode", "all"),
            state_filter=body.get("stateFilter", ""),
            status_filter=body.get("statusFilter", "ALL"),
            diverse_models=bool(body.get("diverseModels", True)),
            cluster_filter=cluster_filter,
            cluster_k=int(body.get("clusterK", 4)),
            weights=body.get("weights"),
        )
        self._send_json(200, res)

    def _handle_mining_clusters(self, params: dict[str, list[str]]) -> None:
        k = _q_int(params, "k", 4) or 4
        state = _q_str(params, "state", "ALL")
        status = _q_str(params, "status", "ALL")
        self._send_json(200, kdd_engine.run_kmeans(k=k, state_filter=state, status_filter=status))

    def _handle_mining_apriori(self, params: dict[str, list[str]]) -> None:
        min_sup = _q_float(params, "minSupport", 0.05) or 0.05
        min_conf = _q_float(params, "minConfidence", 0.45) or 0.45
        target = _q_str(params, "target", "GIRO")
        state = _q_str(params, "state", "ALL")
        self._send_json(
            200,
            kdd_engine.run_apriori(
                min_support=min_sup,
                min_confidence=min_conf,
                target_consequent=target,
                state_filter=state,
            ),
        )

    def _handle_mining_tree(self, params: dict[str, list[str]]) -> None:
        max_depth = _q_int(params, "maxDepth", 3) or 3
        self._send_json(200, kdd_engine.run_decision_tree(max_depth=max_depth))

    def _handle_mining_tree_predict(self, body: dict[str, Any]) -> None:
        res = kdd_engine.predict_tree(
            max_depth=int(body.get("maxDepth", 3)),
            price=float(body.get("price", 85000)),
            year=int(body.get("year", 2021)),
            mileage=int(body.get("mileage", 45000)),
            fipe_percent=int(body.get("fipePercent", 98)),
            transmission=str(body.get("transmission", "AUTOMATICO")),
            state=str(body.get("state", "SP")),
        )
        self._send_json(200, res)

    def _serve_static_or_404(self, path: str) -> None:
        if not FRONTEND_DIST.exists():
            self._send_json(404, {"error": f"Rota não encontrada: {path}"})
            return

        rel = path.lstrip("/") or "index.html"
        target = (FRONTEND_DIST / rel).resolve()
        if not str(target).startswith(str(FRONTEND_DIST.resolve())) or not target.is_file():
            target = FRONTEND_DIST / "index.html"
        if not target.is_file():
            self._send_json(404, {"error": "Frontend build não encontrado."})
            return

        ext = target.suffix.lower()
        mime = {
            ".html": "text/html; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".svg": "image/svg+xml",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".json": "application/json; charset=utf-8",
            ".ico": "image/x-icon",
        }.get(ext, "application/octet-stream")
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    ThreadingHTTPServer.allow_reuse_address = True
    kdd_engine.run_kmeans(k=4, state_filter="ALL", status_filter="ALL")
    kdd_engine.evaluate_knn()
    kdd_engine.run_apriori()
    kdd_engine.run_decision_tree(max_depth=3)
    server = ThreadingHTTPServer((HOST, PORT), GiroHandler)
    print(f"GiroRápido API + Motor KDD rodando em http://localhost:{PORT}")
    print(f"Base SQLite: {DB_PATH} ({kdd_engine.kdd_stats['cleanCount']} registros limpos de {kdd_engine.kdd_stats['rawCount']} brutos)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
        server.server_close()


if __name__ == "__main__":
    main()
