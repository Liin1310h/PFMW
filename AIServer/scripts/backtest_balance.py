"""In bảng độ phủ của dự báo số dư trên dữ liệu giả lập.

Chạy trong AIServer/:  python scripts/backtest_balance.py
"""

from __future__ import annotations

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.evaluation.balance_backtest import coverage_on_synthetic_users  # noqa: E402
from app.evaluation.synthetic import PROFILES  # noqa: E402

HISTORY_DAYS = (28, 56, 120, 182)
HORIZONS = (30, 60, 90)


def main() -> None:
    print("| Hồ sơ | Lịch sử (ngày) | " + " | ".join(f"{h} ngày" for h in HORIZONS) + " |")
    print("|---|---|" + "---|" * len(HORIZONS))
    for profile in PROFILES:
        for history_days in HISTORY_DAYS:
            cells = []
            for horizon in HORIZONS:
                result = coverage_on_synthetic_users(
                    profile,
                    horizon_days=horizon,
                    history_days=history_days,
                    users=200,
                    origins_per_user=1,
                    simulations=1000,
                    seed=2026,
                )
                cells.append(
                    f"{result.coverage:.0%} (rộng {result.mean_relative_width:.0%})",
                )
            print(f"| {profile} | {history_days} | " + " | ".join(cells) + " |")


if __name__ == "__main__":
    main()
