"""Advanced ML implemented with NumPy (scikit-learn is not installed here).

Models compared per target parameter:
  1. SeasonalNaive  - value from 7 days ago (strong time-series baseline)
  2. RidgeRegression - closed-form ridge on engineered features
  3. ExtraTrees      - ensemble of randomised regression trees (like
                       sklearn's ExtraTreesRegressor), implemented here

Feature engineering: lags (1/7/14/30d), rolling mean/std (7/30d),
rainfall + flow context, day-of-year sin/cos seasonality, station
downstream distance. Train/test split is BY TIME (last 20% of dates =
test) to avoid leakage - random splits would leak future into training.
"""
import numpy as np
import pandas as pd

TARGETS = ["do_mg_l", "bod_mg_l", "ph", "turbidity_ntu", "wqi"]
FEATURE_BASE = ["ph", "do_mg_l", "bod_mg_l", "turbidity_ntu", "tds_mg_l",
                "temperature_c", "ammonia_mg_l", "flow_m3_s", "rainfall_mm"]


def build_features(df, target, horizon=1):
    """Return X, y, feature_names, meta(date, station) for direct h-step forecast."""
    frames = []
    for sid, g in df.groupby("station_id"):
        g = g.sort_values("date").copy()
        feats = pd.DataFrame(index=g.index)
        for col in FEATURE_BASE + (["wqi"] if target == "wqi" else []):
            feats[f"{col}_lag1"] = g[col].shift(1)
            feats[f"{col}_lag7"] = g[col].shift(7)
        feats["target_lag14"] = g[target].shift(14)
        feats["target_lag30"] = g[target].shift(30)
        feats["target_roll7_mean"] = g[target].shift(1).rolling(7).mean()
        feats["target_roll7_std"] = g[target].shift(1).rolling(7).std()
        feats["target_roll30_mean"] = g[target].shift(1).rolling(30).mean()
        feats["rainfall_roll7"] = g["rainfall_mm"].shift(1).rolling(7).sum()
        doy = g["date"].dt.dayofyear
        feats["doy_sin"] = np.sin(2 * np.pi * doy / 365.0)
        feats["doy_cos"] = np.cos(2 * np.pi * doy / 365.0)
        feats["distance_km"] = g["distance_from_source_km"] / 2600.0
        feats["y"] = g[target].shift(-horizon)
        feats["date"] = g["date"]
        feats["station_id"] = sid
        frames.append(feats)
    data = pd.concat(frames).dropna().reset_index(drop=True)
    names = [c for c in data.columns if c not in ("y", "date", "station_id")]
    return data[names].to_numpy(float), data["y"].to_numpy(float), names, data


def time_split(data, test_frac=0.2):
    cutoff = data["date"].quantile(1 - test_frac)
    train = data["date"] <= cutoff
    return train.to_numpy(), (~train).to_numpy(), cutoff


def metrics(y_true, y_pred):
    err = y_true - y_pred
    ss_res = float(np.sum(err ** 2))
    ss_tot = float(np.sum((y_true - y_true.mean()) ** 2))
    return {"mae": round(float(np.mean(np.abs(err))), 4),
            "rmse": round(float(np.sqrt(np.mean(err ** 2))), 4),
            "r2": round(1 - ss_res / ss_tot, 4) if ss_tot else 0.0}


class RidgeRegression:
    def __init__(self, alpha=10.0):
        self.alpha = alpha

    def fit(self, X, y):
        self.mu, self.sd = X.mean(0), X.std(0) + 1e-9
        Xs = (X - self.mu) / self.sd
        Xs = np.hstack([Xs, np.ones((len(Xs), 1))])
        a = Xs.T @ Xs + self.alpha * np.eye(Xs.shape[1])
        a[-1, -1] -= self.alpha  # don't penalise intercept
        self.w = np.linalg.solve(a, Xs.T @ y)
        return self

    def predict(self, X):
        Xs = (X - self.mu) / self.sd
        return np.hstack([Xs, np.ones((len(Xs), 1))]) @ self.w


class _Tree:
    """One randomised regression tree (ExtraTrees style)."""
    __slots__ = ("feature", "threshold", "left", "right", "value")

    def __init__(self, value):
        self.value, self.feature = value, -1
        self.left = self.right = None


def _build_tree(X, y, depth, max_depth, min_leaf, rng, max_features):
    node = _Tree(float(y.mean()))
    if depth >= max_depth or len(y) <= 2 * min_leaf or y.std() < 1e-9:
        return node
    best = None
    feats = rng.choice(X.shape[1], size=min(max_features, X.shape[1]), replace=False)
    for f in feats:
        col = X[:, f]
        lo, hi = col.min(), col.max()
        if hi - lo < 1e-12:
            continue
        thr = rng.uniform(lo, hi)  # random split = ExtraTrees idea
        left = col <= thr
        n_left = int(left.sum())
        if n_left < min_leaf or len(y) - n_left < min_leaf:
            continue
        # variance reduction score
        score = (y[left].var() * n_left + y[~left].var() * (len(y) - n_left))
        if best is None or score < best[0]:
            best = (score, f, thr, left)
    if best is None:
        return node
    _, f, thr, left = best
    node.feature, node.threshold = int(f), float(thr)
    node.left = _build_tree(X[left], y[left], depth + 1, max_depth, min_leaf, rng, max_features)
    node.right = _build_tree(X[~left], y[~left], depth + 1, max_depth, min_leaf, rng, max_features)
    return node


def _tree_predict(node, X, out, idx):
    if node.feature == -1:
        out[idx] = node.value
        return
    left = X[idx, node.feature] <= node.threshold
    _tree_predict(node.left, X, out, idx[left])
    _tree_predict(node.right, X, out, idx[~left])


class ExtraTrees:
    def __init__(self, n_trees=40, max_depth=11, min_leaf=12, seed=42):
        self.n_trees, self.max_depth, self.min_leaf, self.seed = n_trees, max_depth, min_leaf, seed

    def fit(self, X, y):
        rng = np.random.default_rng(self.seed)
        max_features = max(4, X.shape[1] // 2)
        self.trees = []
        for _ in range(self.n_trees):
            idx = rng.integers(0, len(y), len(y))  # bootstrap
            self.trees.append(_build_tree(X[idx], y[idx], 0, self.max_depth,
                                          self.min_leaf, rng, max_features))
        return self

    def predict(self, X):
        preds = np.zeros((len(X), len(self.trees)))
        for t, tree in enumerate(self.trees):
            out = np.zeros(len(X))
            _tree_predict(tree, X, out, np.arange(len(X)))
            preds[:, t] = out
        return preds.mean(1)


def evaluate_target(df, target, horizon=1, n_trees=40):
    """Train all 3 models with a time split; return metrics + fitted best model."""
    X, y, names, data = build_features(df, target, horizon)
    train_mask, test_mask, cutoff = time_split(data)
    Xtr, ytr, Xte, yte = X[train_mask], y[train_mask], X[test_mask], y[test_mask]

    # seasonal naive: target value 7 days before the forecast origin.
    # For horizon h, the feature lag7 is the value 7 days before origin.
    lag7_idx = names.index(f"{target}_lag7") if f"{target}_lag7" in names else names.index("target_roll7_mean")
    results = {"seasonal_naive": metrics(yte, Xte[:, lag7_idx])}

    ridge = RidgeRegression().fit(Xtr, ytr)
    results["ridge"] = metrics(yte, ridge.predict(Xte))

    forest = ExtraTrees(n_trees=n_trees).fit(Xtr, ytr)
    results["extra_trees"] = metrics(yte, forest.predict(Xte))

    best = min(results, key=lambda k: results[k]["rmse"])
    model = {"ridge": ridge, "extra_trees": forest}.get(best, ridge)
    info = {"target": target, "horizon_days": horizon, "train_rows": int(train_mask.sum()),
            "test_rows": int(test_mask.sum()), "test_from": str(cutoff.date()),
            "features": names, "models": results, "best_model": best}
    return info, model, names


def detect_anomalies(station_df, window=60, z_thresh=3.5):
    """Rolling z-score anomaly detection on key parameters."""
    out = []
    for col in ["do_mg_l", "bod_mg_l", "turbidity_ntu", "ammonia_mg_l"]:
        s = station_df[col]
        mean = s.rolling(window, min_periods=20).mean()
        std = s.rolling(window, min_periods=20).std().replace(0, np.nan)
        z = ((s - mean) / std).abs()
        for idx in station_df.index[z > z_thresh][-10:]:
            out.append({"date": str(station_df.loc[idx, "date"].date()),
                        "parameter": col, "value": round(float(s.loc[idx]), 2),
                        "z_score": round(float(z.loc[idx]), 2),
                        "message": f"{col} anomaly at {station_df.loc[idx, 'station_name']}: "
                                   f"{round(float(s.loc[idx]), 2)} (z={round(float(z.loc[idx]), 1)})"})
    return sorted(out, key=lambda a: a["date"], reverse=True)[:15]
