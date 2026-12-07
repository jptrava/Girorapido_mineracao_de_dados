import time
import unittest
from pathlib import Path

from db.seed_sqlite import DB_PATH, seed_database
from kdd_engine import KDDEngine


class TestKDDEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if not DB_PATH.exists():
            seed_database(DB_PATH)
        cls.engine = KDDEngine(DB_PATH)

    def test_kdd_cleaning_removes_noise(self) -> None:
        stats = self.engine.kdd_stats
        self.assertGreater(stats["rawCount"], 10000)
        self.assertGreaterEqual(stats["removedGhosts"], 1)
        self.assertGreaterEqual(stats["removedUnclassified"], 1)
        self.assertGreaterEqual(stats["removedMissingFields"], 2)
        self.assertGreaterEqual(stats["removedShortStay"], 1)
        self.assertGreaterEqual(stats["removedOutliers"], 1)
        self.assertGreater(stats["cleanCount"], 10000)

    def test_knn_similar_all_and_alternatives(self) -> None:
        t0 = time.perf_counter()
        res_all = self.engine.find_similar(
            source_model="HONDA CIVIC", source_year=2021, source_state="SP", k=6, mode="all"
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000
        self.assertEqual(len(res_all["neighbors"]), 6)
        self.assertLess(elapsed_ms, 500)
        sims = [n["similarityPercent"] for n in res_all["neighbors"]]
        self.assertEqual(sims, sorted(sims, reverse=True))

        res_alt = self.engine.find_similar(
            source_model="HONDA CIVIC", source_year=2021, source_state="SP", k=6, mode="alternatives"
        )
        self.assertEqual(len(res_alt["neighbors"]), 6)
        for n in res_alt["neighbors"]:
            self.assertNotEqual(n["normalizedModel"], "HONDA CIVIC")

    def test_kmeans_clusters_and_elbow(self) -> None:
        res = self.engine.run_kmeans(k=4, state_filter="ALL", status_filter="ALL")
        self.assertEqual(len(res["clusters"]), 4)
        self.assertEqual(len(res["elbowCurve"]), 5)
        inertias = [e["inertia"] for e in res["elbowCurve"]]
        self.assertGreater(inertias[0], inertias[-1])
        self.assertGreater(res["silhouetteScore"], 0.1)

    def test_evaluation_confusion_matrix(self) -> None:
        ev = self.engine.evaluate_knn()
        self.assertGreater(ev["accuracyPercent"], 40.0)
        self.assertEqual(sum(sum(row.values()) for row in ev["confusionMatrix"].values()), ev["testSize"])

    def test_apriori_rules_and_lift(self) -> None:
        res = self.engine.run_apriori(min_support=0.05, min_confidence=0.45, target_consequent="GIRO")
        self.assertGreater(res["totalTransactions"], 10000)
        self.assertGreater(len(res["rules"]), 0)
        for r in res["rules"]:
            self.assertGreaterEqual(r["lift"], 1.02)
            self.assertGreaterEqual(r["confidencePercent"], 45.0)

    def test_decision_tree_and_predict(self) -> None:
        tree = self.engine.run_decision_tree(max_depth=3)
        self.assertGreater(tree["accuracyPercent"], 45.0)
        self.assertGreater(len(tree["rules"]), 0)
        pred = self.engine.predict_tree(max_depth=3, price=58000, year=2022, mileage=25000, transmission="MANUAL", state="SP")
        self.assertIn(pred["predictedClass"], ("Rápido", "Normal", "Lento"))
        self.assertGreaterEqual(len(pred["pathNodeIds"]), 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
