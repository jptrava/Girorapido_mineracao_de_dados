"""
Motor de Mineração de Dados (KDD) do GiroRápido.

Implementa as 5 etapas do processo KDD diretamente sobre os dados do SQLite:
  1. Seleção       -> leitura da tabela `listings` + métricas de giro
  2. Limpeza       -> remoção de ghosts, NAO_CLASSIFICADO, nulos e outliers (IQR / anti-feirão)
  3. Transformação -> normalização Min-Max [0, 1] e codificação de atributos
  4. Mineração     -> KNN (carros similares + alternativas) e K-Means (clusters de mercado)
  5. Avaliação     -> Curva do Cotovelo (WCSS), Silhouette Score, Acurácia e Matriz de Confusão
"""

from __future__ import annotations

import math
import random
import sqlite3
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

CLUSTER_COLORS = [
    "#669C59",  # Verde GiroRápido
    "#3B82F6",  # Azul
    "#F6AD55",  # Âmbar/Ouro
    "#B87FB0",  # Roxo claro
    "#FC8181",  # Coral
    "#38BDF8",  # Ciano
]


@dataclass
class VehicleRecord:
    id: str
    brand: str
    normalized_model: str
    vehicle_year: int
    version: str
    engine: str
    transmission: str
    state: str
    city: str
    price: float
    mileage: int
    status: str
    days_on_lot: float
    expected_days: float
    fipe_percent: int
    color: str
    store: str
    has_price_drop: bool = False
    # Coordenadas normalizadas [0, 1]
    n_price: float = 0.0
    n_year: float = 0.0
    n_mileage: float = 0.0
    n_giro: float = 0.0


def _quantile(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = (len(sorted_vals) - 1) * q
    lo = int(math.floor(idx))
    hi = int(math.ceil(idx))
    if lo == hi:
        return sorted_vals[lo]
    return sorted_vals[lo] * (hi - idx) + sorted_vals[hi] * (idx - lo)


class KDDEngine:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.records: list[VehicleRecord] = []
        self.kdd_stats: dict[str, Any] = {}
        self.bounds: dict[str, dict[str, float]] = {}
        self.group_profiles: list[dict[str, Any]] = []
        self._kmeans_cache: dict[tuple[int, str, str], dict[str, Any]] = {}
        self._eval_cache: dict[str, Any] | None = None
        self._apriori_cache: dict[tuple[float, float, str, str], dict[str, Any]] = {}
        self._tree_cache: dict[int, dict[str, Any]] = {}
        self.refresh()

    def refresh(self) -> None:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row

        # Lookup do giro esperado por (model, year, state) na janela de 30 dias
        giro_map: dict[tuple[str, int, str], float] = {}
        model_giro_map: dict[tuple[str, str], float] = {}
        for row in conn.execute(
            """
            SELECT normalized_model, vehicle_year, state, median_days_on_lot
              FROM model_market_metrics
             WHERE city = '' AND period_days = 30 AND median_days_on_lot IS NOT NULL
            """
        ):
            if row["vehicle_year"] == 0:
                model_giro_map[(row["normalized_model"], row["state"])] = float(row["median_days_on_lot"])
            else:
                giro_map[(row["normalized_model"], int(row["vehicle_year"]), row["state"])] = float(
                    row["median_days_on_lot"]
                )

        price_drop_ids: set[str] = {
            r["listing_id"]
            for r in conn.execute(
                "SELECT listing_id FROM listing_price_history GROUP BY listing_id HAVING COUNT(*) > 1"
            )
        }

        rows = conn.execute(
            """
            SELECT id, brand, normalized_model, vehicle_year, version, engine, transmission,
                   state, city, price, mileage, status, published_at, first_seen_at,
                   last_seen_at, sold_at, is_ghost, fipe_percent, color, store, is_auction
              FROM listings
            """
        ).fetchall()
        conn.close()

        raw_count = len(rows)
        removed_ghosts = 0
        removed_unclassified = 0
        removed_missing = 0
        removed_short_stay = 0
        candidates: list[tuple[sqlite3.Row, float, float]] = []

        for r in rows:
            if r["is_ghost"]:
                removed_ghosts += 1
                continue
            if r["normalized_model"] == "NAO_CLASSIFICADO" or not r["brand"]:
                removed_unclassified += 1
                continue
            if r["vehicle_year"] is None or r["mileage"] is None or r["price"] is None or r["price"] <= 0:
                removed_missing += 1
                continue
            if r["is_auction"]:
                removed_short_stay += 1
                continue

            pub_iso = r["published_at"] or r["first_seen_at"]
            lot_start = datetime.fromisoformat(pub_iso)
            end_iso = r["sold_at"] if r["status"] == "SOLD" and r["sold_at"] else r["last_seen_at"]
            end_dt = datetime.fromisoformat(end_iso)
            days_on_lot = max(0.0, (end_dt - lot_start).total_seconds() / 86400.0)

            if r["status"] == "SOLD" and r["published_at"] is not None and days_on_lot <= 4.0:
                removed_short_stay += 1
                continue

            expected_days = (
                days_on_lot
                if r["status"] == "SOLD"
                else giro_map.get(
                    (r["normalized_model"], int(r["vehicle_year"]), r["state"]),
                    model_giro_map.get((r["normalized_model"], r["state"]), days_on_lot),
                )
            )
            candidates.append((r, days_on_lot, expected_days))

        # Filtro de outliers por IQR de preço (KDD Etapa 2)
        prices_sorted = sorted(float(c[0]["price"]) for c in candidates)
        q1 = _quantile(prices_sorted, 0.25)
        q3 = _quantile(prices_sorted, 0.75)
        iqr = max(1.0, q3 - q1)
        upper_fence = q3 + 2.5 * iqr
        lower_fence = max(5000.0, q1 - 1.5 * iqr)

        removed_outliers = 0
        clean_records: list[VehicleRecord] = []
        for r, days_on_lot, expected_days in candidates:
            price = float(r["price"])
            if price > upper_fence or price < lower_fence:
                removed_outliers += 1
                continue
            clean_records.append(
                VehicleRecord(
                    id=r["id"],
                    brand=r["brand"],
                    normalized_model=r["normalized_model"],
                    vehicle_year=int(r["vehicle_year"]),
                    version=r["version"] or "",
                    engine=r["engine"] or "1.0",
                    transmission=r["transmission"] or "MANUAL",
                    state=r["state"],
                    city=r["city"] or "",
                    price=price,
                    mileage=int(r["mileage"]),
                    status=r["status"],
                    days_on_lot=round(days_on_lot, 2),
                    expected_days=round(expected_days, 2),
                    fipe_percent=int(r["fipe_percent"] or 100),
                    color=r["color"] or "PRATA",
                    store=r["store"] or "Loja",
                    has_price_drop=(r["id"] in price_drop_ids),
                )
            )

        # Etapa 3: Transformação (Min-Max Scaling)
        self.bounds = {
            "price": {
                "min": min(v.price for v in clean_records),
                "max": max(v.price for v in clean_records),
            },
            "year": {
                "min": float(min(v.vehicle_year for v in clean_records)),
                "max": float(max(v.vehicle_year for v in clean_records)),
            },
            "mileage": {
                "min": float(min(v.mileage for v in clean_records)),
                "max": float(max(v.mileage for v in clean_records)),
            },
            "giro": {
                "min": min(v.expected_days for v in clean_records),
                "max": max(v.expected_days for v in clean_records),
            },
        }

        for v in clean_records:
            v.n_price = self._norm(v.price, "price")
            v.n_year = self._norm(float(v.vehicle_year), "year")
            v.n_mileage = self._norm(float(v.mileage), "mileage")
            v.n_giro = self._norm(v.expected_days, "giro")

        self.records = clean_records
        active_cnt = sum(1 for v in clean_records if v.status == "ACTIVE")
        sold_cnt = len(clean_records) - active_cnt

        self.kdd_stats = {
            "rawCount": raw_count,
            "removedGhosts": removed_ghosts,
            "removedUnclassified": removed_unclassified,
            "removedMissingFields": removed_missing,
            "removedShortStay": removed_short_stay,
            "removedOutliers": removed_outliers,
            "cleanCount": len(clean_records),
            "activeCount": active_cnt,
            "soldCount": sold_cnt,
            "retentionPercent": round((len(clean_records) / raw_count) * 100, 2) if raw_count else 0.0,
            "iqrBounds": {
                "q1": round(q1, 2),
                "q3": round(q3, 2),
                "upperFence": round(upper_fence, 2),
            },
            "normalization": self.bounds,
        }

        self._build_group_profiles()
        self._kmeans_cache.clear()
        self._eval_cache = None
        self._apriori_cache.clear()
        self._tree_cache.clear()

    def _norm(self, val: float, field: str) -> float:
        lo = self.bounds[field]["min"]
        hi = self.bounds[field]["max"]
        if hi <= lo:
            return 0.5
        return max(0.0, min(1.0, (val - lo) / (hi - lo)))

    def _build_group_profiles(self) -> None:
        groups: dict[tuple[str, int, str], list[VehicleRecord]] = defaultdict(list)
        for v in self.records:
            groups[(v.normalized_model, v.vehicle_year, v.state)].append(v)

        profiles = []
        for (model, year, state), items in groups.items():
            prices = sorted(x.price for x in items)
            kms = sorted(x.mileage for x in items)
            giros = sorted(x.expected_days for x in items)
            trans = Counter(x.transmission for x in items).most_common(1)[0][0]
            eng = Counter(x.engine for x in items).most_common(1)[0][0]
            profiles.append(
                {
                    "brand": items[0].brand,
                    "normalizedModel": model,
                    "vehicleYear": year,
                    "state": state,
                    "count": len(items),
                    "medianPrice": round(_quantile(prices, 0.5), 2),
                    "medianMileage": int(round(_quantile([float(k) for k in kms], 0.5))),
                    "medianDaysOnLot": round(_quantile(giros, 0.5), 1),
                    "transmission": trans,
                    "engine": eng,
                }
            )
        profiles.sort(key=lambda p: (p["state"], p["normalizedModel"], -p["vehicleYear"]))
        self.group_profiles = profiles

    def get_options(self) -> dict[str, Any]:
        models = sorted({v.normalized_model for v in self.records})
        states = sorted({v.state for v in self.records})
        years = sorted({v.vehicle_year for v in self.records}, reverse=True)
        return {
            "models": models,
            "states": states,
            "years": years,
            "profiles": self.group_profiles,
            "kddStats": self.kdd_stats,
        }

    def find_similar(
        self,
        *,
        source_model: str | None = None,
        source_year: int | None = None,
        source_state: str | None = None,
        price: float | None = None,
        year: int | None = None,
        mileage: int | None = None,
        transmission: str | None = None,
        target_state: str | None = None,
        expected_days: float | None = None,
        k: int = 8,
        mode: str = "all",
        state_filter: str = "",
        status_filter: str = "ALL",
        diverse_models: bool = True,
        cluster_filter: int | None = None,
        cluster_k: int = 4,
        weights: dict[str, float] | None = None,
    ) -> dict[str, Any]:
        k = max(3, min(25, k))
        w = {
            "price": 1.0,
            "year": 0.85,
            "mileage": 0.70,
            "giro": 0.45,
            "transmission": 0.35,
            "state": 0.20,
        }
        if weights:
            for key in w:
                if key in weights and weights[key] is not None:
                    w[key] = max(0.0, min(2.0, float(weights[key])))

        # Resolve perfil-alvo a partir de um modelo escolhido ou parâmetros manuais
        profile_match = None
        if source_model:
            for p in self.group_profiles:
                if (
                    p["normalizedModel"] == source_model
                    and (source_year is None or p["vehicleYear"] == source_year)
                    and (not source_state or p["state"] == source_state)
                ):
                    profile_match = p
                    break
            if profile_match is None:
                for p in self.group_profiles:
                    if p["normalizedModel"] == source_model:
                        profile_match = p
                        break

        q_price = float(price if price is not None else (profile_match["medianPrice"] if profile_match else 85000.0))
        q_year = int(year if year is not None else (profile_match["vehicleYear"] if profile_match else 2021))
        q_mileage = int(mileage if mileage is not None else (profile_match["medianMileage"] if profile_match else 48000))
        q_trans = (transmission or (profile_match["transmission"] if profile_match else "AUTOMATICO")).upper()
        q_state = (target_state or source_state or (profile_match["state"] if profile_match else "SP")).upper()
        q_giro = float(expected_days if expected_days is not None else (profile_match["medianDaysOnLot"] if profile_match else 18.0))
        q_model = source_model or (profile_match["normalizedModel"] if profile_match else "PERFIL PERSONALIZADO")

        qn_price = self._norm(q_price, "price")
        qn_year = self._norm(float(q_year), "year")
        qn_mileage = self._norm(float(q_mileage), "mileage")
        qn_giro = self._norm(q_giro, "giro")

        weight_sum = sum(w.values()) or 1.0

        # Se o usuário filtrou por um grupo K-Means, calcula o assignment de cada candidato
        kmeans_for_filter = None
        cluster_centroids = None
        if cluster_filter is not None:
            kmeans_for_filter = self.run_kmeans(k=cluster_k, state_filter=state_filter or "ALL", status_filter=status_filter)
            cluster_centroids = [c["normalizedCentroid"] for c in kmeans_for_filter["clusters"]]

        scored: list[tuple[float, VehicleRecord, dict[str, float]]] = []
        for v in self.records:
            if state_filter and state_filter != "ALL" and v.state != state_filter:
                continue
            if status_filter in ("ACTIVE", "SOLD") and v.status != status_filter:
                continue
            if mode == "alternatives" and source_model and v.normalized_model == source_model:
                continue
            if cluster_centroids is not None and cluster_filter is not None and 0 <= cluster_filter < len(cluster_centroids):
                best_cid = min(
                    range(len(cluster_centroids)),
                    key=lambda cid: (
                        (v.n_price - cluster_centroids[cid][0]) ** 2
                        + (v.n_year - cluster_centroids[cid][1]) ** 2
                        + (v.n_mileage - cluster_centroids[cid][2]) ** 2
                        + (v.n_giro - cluster_centroids[cid][3]) ** 2
                    ),
                )
                if best_cid != cluster_filter:
                    continue

            dp = (qn_price - v.n_price) ** 2 * w["price"]
            dy = (qn_year - v.n_year) ** 2 * w["year"]
            dm = (qn_mileage - v.n_mileage) ** 2 * w["mileage"]
            dg = (qn_giro - v.n_giro) ** 2 * w["giro"]
            dt = (0.0 if v.transmission == q_trans else 1.0) * w["transmission"]
            ds = (0.0 if v.state == q_state else 1.0) * w["state"]

            dist = math.sqrt((dp + dy + dm + dg + dt + ds) / weight_sum)
            scored.append((dist, v, {"price": dp, "year": dy, "mileage": dm, "giro": dg}))

        scored.sort(key=lambda item: item[0])

        selected: list[tuple[float, VehicleRecord, dict[str, float]]] = []
        if diverse_models:
            seen_group: set[tuple[str, int]] = set()
            for item in scored:
                key = (item[1].normalized_model, item[1].vehicle_year)
                if key in seen_group:
                    continue
                seen_group.add(key)
                selected.append(item)
                if len(selected) >= k:
                    break
        else:
            selected = scored[:k]

        neighbors = []
        weighted_price_num = 0.0
        weighted_days_num = 0.0
        sim_weight_sum = 0.0

        for idx, (dist, v, contribs) in enumerate(selected, start=1):
            similarity = round(100.0 / (1.0 + 2.4 * dist), 1)
            inv_w = 1.0 / (dist + 0.02)
            weighted_price_num += v.price * inv_w
            weighted_days_num += v.expected_days * inv_w
            sim_weight_sum += inv_w

            price_diff_pct = round(((v.price - q_price) / q_price) * 100.0, 1) if q_price > 0 else 0.0
            km_diff = v.mileage - q_mileage
            year_diff = v.vehicle_year - q_year

            reasons = []
            if abs(price_diff_pct) <= 8:
                reasons.append("preço muito próximo")
            elif price_diff_pct < 0:
                reasons.append(f"{abs(price_diff_pct):.0f}% mais barato")
            else:
                reasons.append(f"{price_diff_pct:.0f}% acima")

            if year_diff == 0:
                reasons.append("mesmo ano")
            else:
                reasons.append(f"{year_diff:+d} ano(s)")

            if abs(km_diff) <= 8000:
                reasons.append("km equivalente")
            elif km_diff < 0:
                reasons.append(f"{abs(km_diff) // 1000} mil km a menos")

            if v.transmission == q_trans:
                reasons.append("mesmo câmbio")

            neighbors.append(
                {
                    "rank": idx,
                    "id": v.id,
                    "brand": v.brand,
                    "normalizedModel": v.normalized_model,
                    "vehicleYear": v.vehicle_year,
                    "version": v.version,
                    "engine": v.engine,
                    "transmission": v.transmission,
                    "state": v.state,
                    "city": v.city,
                    "price": v.price,
                    "mileage": v.mileage,
                    "status": v.status,
                    "daysOnLot": v.expected_days,
                    "fipePercent": v.fipe_percent,
                    "color": v.color,
                    "store": v.store,
                    "distance": round(dist, 4),
                    "similarityPercent": similarity,
                    "priceDiffPercent": price_diff_pct,
                    "kmDiff": km_diff,
                    "yearDiff": year_diff,
                    "sameTransmission": v.transmission == q_trans,
                    "sameState": v.state == q_state,
                    "reasons": reasons,
                    "normalizedCoords": {
                        "price": round(v.n_price, 3),
                        "year": round(v.n_year, 3),
                        "mileage": round(v.n_mileage, 3),
                        "giro": round(v.n_giro, 3),
                    },
                    "contribs": {c_k: round(c_v, 4) for c_k, c_v in contribs.items()},
                }
            )

        est_price = round(weighted_price_num / sim_weight_sum, 2) if sim_weight_sum > 0 else q_price
        est_days = round(weighted_days_num / sim_weight_sum, 1) if sim_weight_sum > 0 else q_giro
        giro_class = "Rápido" if est_days <= 15 else ("Normal" if est_days <= 30 else "Lento")

        # Classifica o perfil-alvo dentro dos clusters K-Means (k=4)
        kmeans_res = self.run_kmeans(k=4, state_filter=state_filter or "ALL", status_filter="ALL")
        target_vec = (qn_price, qn_year, qn_mileage, qn_giro)
        assigned_cluster = min(
            kmeans_res["clusters"],
            key=lambda c: sum(
                (target_vec[i] - c["normalizedCentroid"][i]) ** 2 for i in range(4)
            ),
        )

        # Contexto de dispersão (amostra de fundo + vizinhos)
        neighbor_ids = {n["id"] for n in neighbors}
        rng = random.Random(42)
        pool = [v for v in self.records if v.id not in neighbor_ids and (not state_filter or state_filter == "ALL" or v.state == state_filter)]
        sample_bg = rng.sample(pool, min(140, len(pool)))
        scatter_bg = [
            {
                "id": v.id,
                "label": f"{v.normalized_model} {v.vehicle_year}",
                "price": v.price,
                "mileage": v.mileage,
                "year": v.vehicle_year,
                "daysOnLot": v.expected_days,
                "state": v.state,
            }
            for v in sample_bg
        ]

        return {
            "target": {
                "normalizedModel": q_model,
                "price": q_price,
                "vehicleYear": q_year,
                "mileage": q_mileage,
                "transmission": q_trans,
                "state": q_state,
                "expectedDays": q_giro,
                "estimatedFairPrice": est_price,
                "estimatedDaysOnLot": est_days,
                "predictedGiroClass": giro_class,
                "cluster": {
                    "id": assigned_cluster["id"],
                    "name": assigned_cluster["name"],
                    "color": assigned_cluster["color"],
                },
                "normalizedCoords": {
                    "price": round(qn_price, 3),
                    "year": round(qn_year, 3),
                    "mileage": round(qn_mileage, 3),
                    "giro": round(qn_giro, 3),
                },
            },
            "weights": w,
            "mode": mode,
            "k": k,
            "totalCandidates": len(scored),
            "neighbors": neighbors,
            "scatterBackground": scatter_bg,
            "kddStats": self.kdd_stats,
        }

    @staticmethod
    def _lloyd_kmeans(
        vectors: list[tuple[float, float, float, float]], k: int, seed: int = 42, max_iter: int = 25
    ) -> tuple[list[int], list[list[float]], float, int]:
        n = len(vectors)
        if n == 0:
            return [], [], 0.0, 0
        k = max(1, min(k, n))
        rng = random.Random(seed)

        # Inicialização K-Means++ determinística
        centroids: list[list[float]] = [list(vectors[rng.randrange(n)])]
        for _ in range(1, k):
            dists = []
            for vec in vectors:
                best_d2 = min(
                    (vec[0] - c[0]) ** 2 + (vec[1] - c[1]) ** 2 + (vec[2] - c[2]) ** 2 + (vec[3] - c[3]) ** 2
                    for c in centroids
                )
                dists.append(best_d2)
            total = sum(dists)
            if total <= 0:
                centroids.append(list(vectors[rng.randrange(n)]))
            else:
                pick = rng.uniform(0, total)
                acc = 0.0
                chosen = vectors[-1]
                for vec, d2 in zip(vectors, dists):
                    acc += d2
                    if acc >= pick:
                        chosen = vec
                        break
                centroids.append(list(chosen))

        assignments = [0] * n
        iterations = 0
        inertia = 0.0

        for it in range(1, max_iter + 1):
            iterations = it
            sums = [[0.0, 0.0, 0.0, 0.0] for _ in range(k)]
            counts = [0] * k
            inertia = 0.0

            for idx, vec in enumerate(vectors):
                best_c = 0
                best_d2 = float("inf")
                for ci, c in enumerate(centroids):
                    d2 = (
                        (vec[0] - c[0]) ** 2
                        + (vec[1] - c[1]) ** 2
                        + (vec[2] - c[2]) ** 2
                        + (vec[3] - c[3]) ** 2
                    )
                    if d2 < best_d2:
                        best_d2 = d2
                        best_c = ci
                assignments[idx] = best_c
                inertia += best_d2
                counts[best_c] += 1
                s = sums[best_c]
                s[0] += vec[0]
                s[1] += vec[1]
                s[2] += vec[2]
                s[3] += vec[3]

            max_shift = 0.0
            for ci in range(k):
                if counts[ci] > 0:
                    new_c = [sums[ci][j] / counts[ci] for j in range(4)]
                else:
                    new_c = list(vectors[rng.randrange(n)])
                shift = sum((new_c[j] - centroids[ci][j]) ** 2 for j in range(4))
                max_shift = max(max_shift, shift)
                centroids[ci] = new_c

            if max_shift < 1e-6:
                break

        return assignments, centroids, inertia, iterations

    @staticmethod
    def _silhouette_sample(
        vectors: list[tuple[float, float, float, float]],
        assignments: list[int],
        k: int,
        sample_size: int = 320,
    ) -> float:
        if k <= 1 or len(vectors) <= k:
            return 0.0
        rng = random.Random(42)
        indices = list(range(len(vectors)))
        if len(indices) > sample_size:
            indices = rng.sample(indices, sample_size)

        by_cluster: dict[int, list[tuple[float, float, float, float]]] = defaultdict(list)
        for idx in indices:
            by_cluster[assignments[idx]].append(vectors[idx])

        scores: list[float] = []
        for idx in indices:
            c_id = assignments[idx]
            v = vectors[idx]
            own = by_cluster[c_id]
            if len(own) <= 1:
                scores.append(0.0)
                continue
            a = sum(
                math.sqrt(sum((v[j] - o[j]) ** 2 for j in range(4))) for o in own
            ) / (len(own) - 1)

            b = float("inf")
            for other_id, pts in by_cluster.items():
                if other_id == c_id or not pts:
                    continue
                dist_other = sum(
                    math.sqrt(sum((v[j] - o[j]) ** 2 for j in range(4))) for o in pts
                ) / len(pts)
                if dist_other < b:
                    b = dist_other

            if b == float("inf"):
                scores.append(0.0)
            else:
                denom = max(a, b)
                scores.append((b - a) / denom if denom > 0 else 0.0)

        return round(sum(scores) / len(scores), 3) if scores else 0.0

    def _name_clusters(self, cluster_summaries: list[dict[str, Any]]) -> None:
        used_names: set[str] = set()
        # Ordena por preço médio para nomeação consistente e intuitiva
        ordered = sorted(cluster_summaries, key=lambda c: c["centroid"]["avgPrice"])
        n = len(ordered)
        for idx, c in enumerate(ordered):
            cen = c["centroid"]
            days = cen["avgDaysOnLot"]
            year = cen["avgYear"]
            km = cen["avgMileage"]

            if idx == 0:
                candidate = "Econômicos de Giro Rápido" if days <= 18 else "Entrada / Maior Quilometragem"
                tip = "Ideal para giro rápido de caixa: ticket de entrada baixo e alta demanda de varejo."
            elif idx == n - 1:
                candidate = "Premium / Alto Ticket" if days <= 32 else "Alto Ticket e Giro Lento"
                tip = "Maior valor unitário e margem por carro, porém exige mais capital e tempo de pátio."
            elif days <= 20 and year >= 2020:
                candidate = "Seminovos de Alta Liquidez"
                tip = "Melhor equilíbrio entre ano recente, preço intermediário e saída rápida."
            elif km >= 65000 or year < 2019.5:
                candidate = "Usados Intermediários"
                tip = "Faixa de menor preço com maior quilometragem; bom para revenda com foco em margem."
            else:
                candidate = "SUVs & Intermediários Equilibrados"
                tip = "Segmento intermediário/SUV com procura estável e ticket médio-alto."

            if candidate in used_names:
                candidate = f"{candidate} ({idx + 1})"
            used_names.add(candidate)
            c["name"] = candidate
            c["businessTip"] = tip

    def run_kmeans(
        self, k: int = 4, state_filter: str = "ALL", status_filter: str = "ALL"
    ) -> dict[str, Any]:
        k = max(2, min(6, k))
        state_key = (state_filter or "ALL").upper()
        status_key = (status_filter or "ALL").upper()
        cache_key = (k, state_key, status_key)
        if cache_key in self._kmeans_cache:
            return self._kmeans_cache[cache_key]

        subset = [
            v
            for v in self.records
            if (state_key == "ALL" or v.state == state_key)
            and (status_key == "ALL" or v.status == status_key)
        ]
        vectors = [(v.n_price, v.n_year, v.n_mileage, v.n_giro) for v in subset]

        assignments, centroids, inertia, iterations = self._lloyd_kmeans(vectors, k=k, seed=42)
        silhouette = self._silhouette_sample(vectors, assignments, k=k)

        # Curva do Cotovelo (Elbow) de k=2 até k=6 sobre amostra determinística (rápido e fiel)
        rng = random.Random(42)
        elbow_sample = vectors if len(vectors) <= 1500 else rng.sample(vectors, 1500)
        elbow_curve = []
        for ek in range(2, 7):
            _, _, e_inertia, _ = self._lloyd_kmeans(elbow_sample, k=ek, seed=42, max_iter=18)
            elbow_curve.append({"k": ek, "inertia": round(e_inertia, 2)})

        grouped: dict[int, list[VehicleRecord]] = defaultdict(list)
        for rec, cid in zip(subset, assignments):
            grouped[cid].append(rec)

        total_n = len(subset) or 1
        cluster_summaries: list[dict[str, Any]] = []
        for cid in range(k):
            items = grouped[cid]
            if not items:
                continue
            avg_price = sum(x.price for x in items) / len(items)
            avg_km = sum(x.mileage for x in items) / len(items)
            avg_year = sum(x.vehicle_year for x in items) / len(items)
            avg_days = sum(x.expected_days for x in items) / len(items)
            avg_fipe = sum(x.fipe_percent for x in items) / len(items)

            top_models = [
                {"model": m, "count": cnt}
                for m, cnt in Counter(x.normalized_model for x in items).most_common(5)
            ]

            cluster_summaries.append(
                {
                    "id": cid,
                    "name": f"Cluster {cid + 1}",
                    "color": CLUSTER_COLORS[cid % len(CLUSTER_COLORS)],
                    "count": len(items),
                    "sharePercent": round((len(items) / total_n) * 100, 1),
                    "normalizedCentroid": [round(val, 4) for val in centroids[cid]],
                    "centroid": {
                        "avgPrice": round(avg_price, 2),
                        "avgMileage": int(round(avg_km)),
                        "avgYear": round(avg_year, 1),
                        "avgDaysOnLot": round(avg_days, 1),
                        "avgFipePercent": round(avg_fipe, 1),
                    },
                    "topModels": top_models,
                }
            )

        self._name_clusters(cluster_summaries)
        cluster_summaries.sort(key=lambda c: c["centroid"]["avgPrice"])

        # Remapeia IDs visuais após ordenação por preço para cores/ordem sempre consistentes
        old_to_new = {c["id"]: new_idx for new_idx, c in enumerate(cluster_summaries)}
        for new_idx, c in enumerate(cluster_summaries):
            old_cid = c["id"]
            c["id"] = new_idx
            c["color"] = CLUSTER_COLORS[new_idx % len(CLUSTER_COLORS)]

            # Veículos representativos mais próximos ao centróide do cluster (modelos distintos)
            cen_norm = c["normalizedCentroid"]
            items_sorted = sorted(
                grouped[old_cid],
                key=lambda v: (
                    (v.n_price - cen_norm[0]) ** 2
                    + (v.n_year - cen_norm[1]) ** 2
                    + (v.n_mileage - cen_norm[2]) ** 2
                    + (v.n_giro - cen_norm[3]) ** 2
                ),
            )
            rep_vehicles = []
            seen_rep: set[tuple[str, int]] = set()
            for v in items_sorted:
                key_rep = (v.normalized_model, v.vehicle_year)
                if key_rep in seen_rep:
                    continue
                seen_rep.add(key_rep)
                rep_vehicles.append(
                    {
                        "id": v.id,
                        "brand": v.brand,
                        "normalizedModel": v.normalized_model,
                        "vehicleYear": v.vehicle_year,
                        "version": v.version,
                        "transmission": v.transmission,
                        "state": v.state,
                        "city": v.city,
                        "price": v.price,
                        "mileage": v.mileage,
                        "daysOnLot": v.expected_days,
                        "status": v.status,
                    }
                )
                if len(rep_vehicles) >= 18:
                    break
            c["sampleVehicles"] = rep_vehicles

        # Amostra estratificada para o scatter plot no frontend (~240 pontos)
        scatter_points = []
        per_cluster = max(25, 240 // max(1, len(cluster_summaries)))
        for old_cid, new_cid in old_to_new.items():
            items = grouped[old_cid]
            chosen = items if len(items) <= per_cluster else rng.sample(items, per_cluster)
            for v in chosen:
                scatter_points.append(
                    {
                        "id": v.id,
                        "model": v.normalized_model,
                        "year": v.vehicle_year,
                        "price": v.price,
                        "mileage": v.mileage,
                        "daysOnLot": v.expected_days,
                        "state": v.state,
                        "status": v.status,
                        "transmission": v.transmission,
                        "clusterId": new_cid,
                    }
                )

        result = {
            "k": k,
            "state": state_key,
            "status": status_key,
            "totalAnalyzed": len(subset),
            "iterations": iterations,
            "inertia": round(inertia, 2),
            "silhouetteScore": silhouette,
            "elbowCurve": elbow_curve,
            "clusters": cluster_summaries,
            "points": scatter_points,
            "kddStats": self.kdd_stats,
        }
        self._kmeans_cache[cache_key] = result
        return result

    def evaluate_knn(self) -> dict[str, Any]:
        """Etapa 5 do KDD: validação 80/20 sobre veículos vendidos reais (SOLD)."""
        if self._eval_cache is not None:
            return self._eval_cache

        sold = [v for v in self.records if v.status == "SOLD"]
        rng = random.Random(42)
        sample = sold if len(sold) <= 1500 else rng.sample(sold, 1500)
        split = int(len(sample) * 0.8)
        train = sample[:split]
        test = sample[split:]

        classes = ["Rápido", "Normal", "Lento"]

        def giro_label(days: float) -> str:
            return "Rápido" if days <= 15.0 else ("Normal" if days <= 30.0 else "Lento")

        matrix = {actual: {pred: 0 for pred in classes} for actual in classes}
        correct = 0
        price_abs_errors: list[float] = []
        days_abs_errors: list[float] = []

        for t in test:
            dists: list[tuple[float, VehicleRecord]] = []
            for tr in train:
                d = math.sqrt(
                    (t.n_price - tr.n_price) ** 2
                    + 0.85 * (t.n_year - tr.n_year) ** 2
                    + 0.70 * (t.n_mileage - tr.n_mileage) ** 2
                    + (0.0 if t.transmission == tr.transmission else 0.35)
                )
                dists.append((d, tr))
            dists.sort(key=lambda x: x[0])
            top5 = [x[1] for x in dists[:5]]

            pred_days = sum(x.days_on_lot for x in top5) / len(top5)
            pred_price = sum(x.price for x in top5) / len(top5)

            actual_cls = giro_label(t.days_on_lot)
            pred_cls = giro_label(pred_days)
            matrix[actual_cls][pred_cls] += 1
            if actual_cls == pred_cls:
                correct += 1

            price_abs_errors.append(abs(t.price - pred_price))
            days_abs_errors.append(abs(t.days_on_lot - pred_days))

        n_test = len(test) or 1
        self._eval_cache = {
            "trainSize": len(train),
            "testSize": len(test),
            "k": 5,
            "accuracyPercent": round((correct / n_test) * 100, 1),
            "maePrice": round(sum(price_abs_errors) / n_test, 2),
            "maeDays": round(sum(days_abs_errors) / n_test, 2),
            "classes": classes,
            "confusionMatrix": matrix,
        }
        return self._eval_cache

    # ------------------------------------------------------------------ #
    #  Regras de Associação (Algoritmo Apriori)                           #
    # ------------------------------------------------------------------ #

    @staticmethod
    def _discretize_vehicle(v: VehicleRecord) -> list[str]:
        items: list[str] = []
        if v.price <= 65000:
            items.append("Preço: Até R$ 65 mil")
        elif v.price <= 110000:
            items.append("Preço: R$ 65k – 110k")
        elif v.price <= 170000:
            items.append("Preço: R$ 110k – 170k")
        else:
            items.append("Preço: Acima de R$ 170k")

        if v.vehicle_year <= 2018:
            items.append("Ano: 2017–2018")
        elif v.vehicle_year <= 2020:
            items.append("Ano: 2019–2020")
        else:
            items.append("Ano: 2021–2023")

        if v.mileage <= 40000:
            items.append("Km: Baixa (≤ 40 mil)")
        elif v.mileage <= 80000:
            items.append("Km: Média (40k–80k)")
        else:
            items.append("Km: Alta (> 80 mil)")

        items.append("Câmbio: Automático" if v.transmission == "AUTOMATICO" else "Câmbio: Manual")
        items.append(f"UF: {v.state}")

        if v.fipe_percent <= 95:
            items.append("FIPE: Abaixo da tabela (≤ 95%)")
        elif v.fipe_percent <= 102:
            items.append("FIPE: Na tabela (96–102%)")
        else:
            items.append("FIPE: Acima da tabela (> 102%)")

        if v.has_price_drop:
            items.append("Histórico: Teve redução de preço")

        if v.expected_days <= 15.0:
            items.append("Giro: Rápido (≤ 15 dias)")
        elif v.expected_days <= 30.0:
            items.append("Giro: Normal (15–30 dias)")
        else:
            items.append("Giro: Lento (> 30 dias)")

        return items

    def run_apriori(
        self,
        min_support: float = 0.05,
        min_confidence: float = 0.45,
        target_consequent: str = "GIRO",
        state_filter: str = "ALL",
    ) -> dict[str, Any]:
        min_support = max(0.02, min(0.50, float(min_support)))
        min_confidence = max(0.20, min(0.95, float(min_confidence)))
        target_key = (target_consequent or "GIRO").upper()
        state_key = (state_filter or "ALL").upper()
        cache_key = (round(min_support, 3), round(min_confidence, 3), target_key, state_key)
        if cache_key in self._apriori_cache:
            return self._apriori_cache[cache_key]

        subset = [v for v in self.records if state_key == "ALL" or v.state == state_key]
        transactions = [frozenset(self._discretize_vehicle(v)) for v in subset]
        n = len(transactions) or 1
        min_cnt = max(2, int(math.ceil(min_support * n)))

        # L1: itemsets frequentes de tamanho 1
        c1: Counter[str] = Counter()
        for t in transactions:
            for item in t:
                c1[item] += 1
        l1 = {frozenset([item]): cnt for item, cnt in c1.items() if cnt >= min_cnt}

        freq_items_1 = sorted(l1.keys(), key=lambda x: next(iter(x)))

        # L2: itemsets frequentes de tamanho 2
        l2_counts: Counter[frozenset[str]] = Counter()
        items_1_set = {next(iter(k)) for k in freq_items_1}
        filtered_tx = [sorted(t & items_1_set) for t in transactions]
        for tx in filtered_tx:
            m = len(tx)
            for i in range(m):
                a = tx[i]
                for j in range(i + 1, m):
                    l2_counts[frozenset((a, tx[j]))] += 1
        l2 = {k: cnt for k, cnt in l2_counts.items() if cnt >= min_cnt}

        # L3: itemsets frequentes de tamanho 3 (usando pares frequentes de L2)
        l3_counts: Counter[frozenset[str]] = Counter()
        l2_keys = set(l2.keys())
        for tx in filtered_tx:
            m = len(tx)
            if m < 3:
                continue
            for i in range(m):
                for j in range(i + 1, m):
                    pair = frozenset((tx[i], tx[j]))
                    if pair not in l2_keys:
                        continue
                    for k_idx in range(j + 1, m):
                        if frozenset((tx[i], tx[k_idx])) in l2_keys and frozenset((tx[j], tx[k_idx])) in l2_keys:
                            l3_counts[frozenset((tx[i], tx[j], tx[k_idx]))] += 1
        l3 = {k: cnt for k, cnt in l3_counts.items() if cnt >= min_cnt}

        support_counts: dict[frozenset[str], int] = {}
        support_counts.update(l1)
        support_counts.update(l2)
        support_counts.update(l3)

        def matches_target(conseq: str) -> bool:
            if target_key == "FAST":
                return conseq == "Giro: Rápido (≤ 15 dias)"
            if target_key == "GIRO":
                return conseq.startswith("Giro:")
            return not conseq.startswith("UF:")

        rules: list[dict[str, Any]] = []
        for itemset, sup_cnt in list(l2.items()) + list(l3.items()):
            sup = sup_cnt / n
            items_list = sorted(itemset)
            for conseq in items_list:
                if not matches_target(conseq):
                    continue
                antecedent = frozenset(itemset - {conseq})
                ant_cnt = support_counts.get(antecedent, 0)
                conseq_cnt = support_counts.get(frozenset([conseq]), 0)
                if ant_cnt == 0 or conseq_cnt == 0:
                    continue
                conf = sup_cnt / ant_cnt
                if conf < min_confidence:
                    continue
                conseq_sup = conseq_cnt / n
                lift = conf / conseq_sup if conseq_sup > 0 else 0.0
                if lift < 1.02:
                    continue

                ant_sorted = sorted(antecedent)
                ant_text = " + ".join(ant_sorted)
                explanation = (
                    f"Quando o veículo tem {ant_text}, em {conf * 100:.1f}% dos casos "
                    f"ele apresenta '{conseq}' ({lift:.2f}× mais chance que a média do mercado)."
                )
                rules.append(
                    {
                        "antecedents": ant_sorted,
                        "consequent": conseq,
                        "count": sup_cnt,
                        "supportPercent": round(sup * 100, 1),
                        "confidencePercent": round(conf * 100, 1),
                        "lift": round(lift, 2),
                        "explanation": explanation,
                    }
                )

        rules.sort(key=lambda r: (-r["lift"], -r["confidencePercent"], -r["supportPercent"]))
        top_items = [
            {"item": next(iter(k)), "count": cnt, "supportPercent": round((cnt / n) * 100, 1)}
            for k, cnt in sorted(l1.items(), key=lambda x: -x[1])[:12]
        ]

        res = {
            "totalTransactions": len(transactions),
            "minSupportPercent": round(min_support * 100, 1),
            "minConfidencePercent": round(min_confidence * 100, 1),
            "targetConsequent": target_key,
            "state": state_key,
            "frequentItemsetsCount": len(l1) + len(l2) + len(l3),
            "rulesCount": len(rules),
            "rules": rules[:30],
            "topItems": top_items,
        }
        self._apriori_cache[cache_key] = res
        return res

    # ------------------------------------------------------------------ #
    #  Árvore de Decisão (CART com Impureza de Gini)                      #
    # ------------------------------------------------------------------ #

    @staticmethod
    def _gini_from_counts(counts: list[int], total: int) -> float:
        if total <= 0:
            return 0.0
        return 1.0 - sum((c / total) ** 2 for c in counts)

    @staticmethod
    def _format_threshold(feature: str, threshold: float) -> tuple[str, str]:
        if feature == "price":
            val = f"R$ {threshold:,.0f}".replace(",", ".")
            return f"≤ {val}", f"> {val}"
        if feature == "vehicle_year":
            yr = int(math.floor(threshold))
            return f"≤ {yr}", f"> {yr}"
        if feature == "mileage":
            km = f"{threshold / 1000:.0f} mil km"
            return f"≤ {km}", f"> {km}"
        if feature == "fipe_percent":
            return f"≤ {threshold:.0f}% FIPE", f"> {threshold:.0f}% FIPE"
        if feature == "is_auto":
            return "Manual", "Automático"
        if feature == "is_sp":
            return "Outros Estados", "São Paulo (SP)"
        return f"≤ {threshold:.2f}", f"> {threshold:.2f}"

    def _get_tree_features_meta(self) -> list[tuple[str, str]]:
        return [
            ("price", "Preço (R$)"),
            ("vehicle_year", "Ano-Modelo"),
            ("mileage", "Quilometragem"),
            ("fipe_percent", "% Tabela FIPE"),
            ("is_auto", "Câmbio"),
            ("is_sp", "Região SP"),
        ]

    @staticmethod
    def _record_to_tree_vec(v: VehicleRecord) -> dict[str, float]:
        return {
            "price": v.price,
            "vehicle_year": float(v.vehicle_year),
            "mileage": float(v.mileage),
            "fipe_percent": float(v.fipe_percent),
            "is_auto": 1.0 if v.transmission == "AUTOMATICO" else 0.0,
            "is_sp": 1.0 if v.state == "SP" else 0.0,
        }

    def run_decision_tree(self, max_depth: int = 3) -> dict[str, Any]:
        max_depth = max(2, min(4, int(max_depth)))
        if max_depth in self._tree_cache:
            return self._tree_cache[max_depth]

        classes = ["Rápido", "Normal", "Lento"]
        class_to_idx = {c: i for i, c in enumerate(classes)}

        def giro_idx(days: float) -> int:
            return 0 if days <= 15.0 else (1 if days <= 30.0 else 2)

        sold = [v for v in self.records if v.status == "SOLD"]
        rng = random.Random(42)
        sample = sold if len(sold) <= 1500 else rng.sample(sold, 1500)
        split = int(len(sample) * 0.8)
        train_recs = sample[:split]
        test_recs = sample[split:]

        train_rows = [(self._record_to_tree_vec(v), giro_idx(v.days_on_lot)) for v in train_recs]
        test_rows = [(self._record_to_tree_vec(v), giro_idx(v.days_on_lot)) for v in test_recs]

        features_meta = self._get_tree_features_meta()
        importance_acc: dict[str, float] = {f[0]: 0.0 for f in features_meta}
        node_counter = [0]
        total_train = max(1, len(train_rows))

        def build_node(rows: list[tuple[dict[str, float], int]], depth: int) -> dict[str, Any]:
            node_id = node_counter[0]
            node_counter[0] += 1
            n_samples = len(rows)
            counts = [0, 0, 0]
            for _, y in rows:
                counts[y] += 1
            gini = self._gini_from_counts(counts, n_samples)
            best_cls_idx = max(range(3), key=lambda i: counts[i])
            pred_cls = classes[best_cls_idx]
            conf_pct = round((counts[best_cls_idx] / max(1, n_samples)) * 100, 1)

            def make_leaf() -> dict[str, Any]:
                return {
                    "id": node_id,
                    "isLeaf": True,
                    "depth": depth,
                    "samples": n_samples,
                    "gini": round(gini, 3),
                    "classCounts": {classes[i]: counts[i] for i in range(3)},
                    "predictedClass": pred_cls,
                    "confidencePercent": conf_pct,
                }

            if depth >= max_depth or n_samples < 40 or gini < 0.01:
                return make_leaf()

            best_gain = 0.0
            best_feat = ""
            best_label = ""
            best_thresh = 0.0
            best_left: list[tuple[dict[str, float], int]] = []
            best_right: list[tuple[dict[str, float], int]] = []

            for feat_key, feat_label in features_meta:
                vals = sorted({r[0][feat_key] for r in rows})
                if len(vals) <= 1:
                    continue
                if len(vals) > 12:
                    step = max(1, len(vals) // 10)
                    candidates = [(vals[i] + vals[min(i + step, len(vals) - 1)]) / 2.0 for i in range(0, len(vals) - 1, step)]
                else:
                    candidates = [(vals[i] + vals[i + 1]) / 2.0 for i in range(len(vals) - 1)]

                for thresh in candidates:
                    left_rows = [r for r in rows if r[0][feat_key] <= thresh]
                    right_rows = [r for r in rows if r[0][feat_key] > thresh]
                    if len(left_rows) < 20 or len(right_rows) < 20:
                        continue
                    lc = [0, 0, 0]
                    for _, y in left_rows:
                        lc[y] += 1
                    rc = [counts[i] - lc[i] for i in range(3)]
                    g_left = self._gini_from_counts(lc, len(left_rows))
                    g_right = self._gini_from_counts(rc, len(right_rows))
                    weighted_g = (len(left_rows) / n_samples) * g_left + (len(right_rows) / n_samples) * g_right
                    gain = gini - weighted_g
                    if gain > best_gain:
                        best_gain = gain
                        best_feat = feat_key
                        best_label = feat_label
                        best_thresh = thresh
                        best_left = left_rows
                        best_right = right_rows

            if best_gain <= 0.002 or not best_feat:
                return make_leaf()

            importance_acc[best_feat] += (n_samples / total_train) * best_gain
            left_lbl, right_lbl = self._format_threshold(best_feat, best_thresh)

            return {
                "id": node_id,
                "isLeaf": False,
                "depth": depth,
                "feature": best_feat,
                "featureLabel": best_label,
                "threshold": round(best_thresh, 2),
                "leftLabel": left_lbl,
                "rightLabel": right_lbl,
                "samples": n_samples,
                "gini": round(gini, 3),
                "classCounts": {classes[i]: counts[i] for i in range(3)},
                "predictedClass": pred_cls,
                "confidencePercent": conf_pct,
                "left": build_node(best_left, depth + 1),
                "right": build_node(best_right, depth + 1),
            }

        tree_root = build_node(train_rows, 0)

        # Avaliação no conjunto de teste (mesmo 20% do KNN)
        matrix = {actual: {pred: 0 for pred in classes} for actual in classes}
        correct = 0
        for vec, actual_idx in test_rows:
            node = tree_root
            while not node["isLeaf"]:
                node = node["left"] if vec[node["feature"]] <= node["threshold"] else node["right"]
            pred_cls = node["predictedClass"]
            actual_cls = classes[actual_idx]
            matrix[actual_cls][pred_cls] += 1
            if pred_cls == actual_cls:
                correct += 1

        imp_sum = sum(importance_acc.values()) or 1.0
        feature_importance = sorted(
            [
                {
                    "feature": f_key,
                    "label": f_label,
                    "importancePercent": round((importance_acc[f_key] / imp_sum) * 100, 1),
                }
                for f_key, f_label in features_meta
            ],
            key=lambda x: -x["importancePercent"],
        )

        # Extrai caminhos da raiz até as folhas em linguagem natural
        leaf_rules: list[dict[str, Any]] = []

        def collect_rules(node: dict[str, Any], conds: list[str]) -> None:
            if node["isLeaf"]:
                leaf_rules.append(
                    {
                        "leafId": node["id"],
                        "conditions": conds,
                        "predictedClass": node["predictedClass"],
                        "confidencePercent": node["confidencePercent"],
                        "samples": node["samples"],
                    }
                )
                return
            collect_rules(node["left"], [*conds, f"{node['featureLabel']} {node['leftLabel']}"])
            collect_rules(node["right"], [*conds, f"{node['featureLabel']} {node['rightLabel']}"])

        collect_rules(tree_root, [])
        leaf_rules.sort(key=lambda r: (-r["confidencePercent"], -r["samples"]))

        knn_eval = self.evaluate_knn()
        res = {
            "maxDepth": max_depth,
            "trainSize": len(train_rows),
            "testSize": len(test_rows),
            "accuracyPercent": round((correct / max(1, len(test_rows))) * 100, 1),
            "knnAccuracyPercent": knn_eval["accuracyPercent"],
            "classes": classes,
            "confusionMatrix": matrix,
            "featureImportance": feature_importance,
            "tree": tree_root,
            "rules": leaf_rules,
        }
        self._tree_cache[max_depth] = res
        return res

    def predict_tree(
        self,
        *,
        max_depth: int = 3,
        price: float = 85000.0,
        year: int = 2021,
        mileage: int = 45000,
        fipe_percent: int = 98,
        transmission: str = "AUTOMATICO",
        state: str = "SP",
    ) -> dict[str, Any]:
        tree_res = self.run_decision_tree(max_depth=max_depth)
        vec = {
            "price": float(price),
            "vehicle_year": float(year),
            "mileage": float(mileage),
            "fipe_percent": float(fipe_percent),
            "is_auto": 1.0 if transmission.upper() == "AUTOMATICO" else 0.0,
            "is_sp": 1.0 if state.upper() == "SP" else 0.0,
        }
        node = tree_res["tree"]
        path_ids: list[int] = [node["id"]]
        steps: list[str] = []
        while not node["isLeaf"]:
            go_left = vec[node["feature"]] <= node["threshold"]
            steps.append(
                f"{node['featureLabel']} {node['leftLabel'] if go_left else node['rightLabel']}"
            )
            node = node["left"] if go_left else node["right"]
            path_ids.append(node["id"])

        return {
            "predictedClass": node["predictedClass"],
            "confidencePercent": node["confidencePercent"],
            "samples": node["samples"],
            "pathNodeIds": path_ids,
            "steps": steps,
        }
