import unittest

from app.data import load_dataset, stations
from app.forecast import forecast
from app.ml import ExtraTrees, RidgeRegression, metrics
from app.rag import get_index
from app.wqi import category, compute_wqi, suitability
import numpy as np


class TestWQI(unittest.TestCase):
    def test_clean_water_scores_high(self):
        wqi, cat, _ = compute_wqi({"ph": 7.4, "do_mg_l": 8.5, "bod_mg_l": 1.2,
                                   "turbidity_ntu": 8, "tds_mg_l": 180,
                                   "ammonia_mg_l": 0.05, "total_coliform_mpn_100ml": 200})
        self.assertGreaterEqual(wqi, 80)
        self.assertEqual(cat, "Good")

    def test_polluted_water_scores_low(self):
        wqi, cat, _ = compute_wqi({"ph": 7.9, "do_mg_l": 3.0, "bod_mg_l": 9,
                                   "turbidity_ntu": 120, "tds_mg_l": 650,
                                   "ammonia_mg_l": 1.4, "total_coliform_mpn_100ml": 200000})
        self.assertLess(wqi, 40)
        self.assertEqual(cat, "Very Poor")

    def test_suitability_bathing(self):
        good = {"ph": 7.4, "do_mg_l": 7, "bod_mg_l": 2, "tds_mg_l": 300,
                "total_coliform_mpn_100ml": 400}
        self.assertTrue(suitability(good)["bathing"])
        self.assertEqual(category(65), "Moderate")


class TestDatasetAndForecast(unittest.TestCase):
    def test_large_dataset(self):
        df = load_dataset()
        self.assertGreater(len(df), 20000)
        self.assertGreaterEqual(df.station_id.nunique(), 10)
        self.assertFalse(df[["ph", "do_mg_l", "bod_mg_l"]].isna().any().any())

    def test_stations_downstream_order(self):
        sts = stations()
        distances = [s["distance_from_source_km"] for s in sts]
        self.assertEqual(distances, sorted(distances))

    def test_forecast_7_and_30_days(self):
        for days in (7, 30):
            result = forecast("varanasi", days)
            self.assertEqual(len(result["forecast"]), days)
            for row in result["forecast"]:
                self.assertTrue(0 <= row["wqi"] <= 100)
                self.assertLessEqual(row["wqi_ci_low"], row["wqi_ci_high"])


class TestMLModels(unittest.TestCase):
    def test_ridge_and_forest_learn(self):
        rng = np.random.default_rng(0)
        X = rng.normal(size=(400, 4))
        y = 3 * X[:, 0] - 2 * X[:, 1] + rng.normal(0, 0.1, 400)
        for model in (RidgeRegression(), ExtraTrees(n_trees=15)):
            model.fit(X[:300], y[:300])
            m = metrics(y[300:], model.predict(X[300:]))
            self.assertGreater(m["r2"], 0.80)


class TestRAG(unittest.TestCase):
    def test_retrieval_finds_cpcb_bathing_standard(self):
        results = get_index().search("CPCB bathing standard BOD dissolved oxygen limit", top_k=3)
        self.assertTrue(results)
        joined = " ".join(r["text"] for r in results).lower()
        self.assertIn("bathing", joined)

    def test_retrieval_finds_kanpur_pollution(self):
        results = get_index().search("Why is BOD high in Kanpur tannery sewage?", top_k=3)
        self.assertTrue(any("kanpur" in r["text"].lower() for r in results))


if __name__ == "__main__":
    unittest.main()
