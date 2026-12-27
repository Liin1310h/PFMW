"""Sinh dữ liệu chi tiêu giả lập để kiểm tra độ phủ của khoảng dự báo.

Đây không phải dữ liệu người dùng thật. Mỗi hồ sơ mô phỏng một kiểu chi
tiêu hay gặp ở sinh viên và người mới đi làm (số tiền tính bằng VND).
Kết quả kiểm tra trên dữ liệu này chỉ cho biết thuật toán có hợp lý
không, chưa chứng minh được độ chính xác với người dùng thật.
"""

from __future__ import annotations

from datetime import date, timedelta

import numpy as np

PROFILES = ("steady", "spiky", "payday", "drift")


def generate_daily_spending(
    profile: str,
    start: date,
    days: int,
    rng: np.random.Generator,
) -> np.ndarray:
    if profile not in PROFILES:
        raise ValueError(f"Hồ sơ không hợp lệ: {profile}")

    dates = [start + timedelta(days=offset) for offset in range(days)]
    weekend = np.array([day.weekday() >= 5 for day in dates])
    # Mỗi người có mức chi riêng, để các người dùng giả lập không giống hệt nhau.
    person_level = rng.lognormal(mean=0.0, sigma=0.3)

    if profile == "spiky":
        # Nhiều ngày không chi, có ngày mua món lớn.
        active = rng.random(days) < 0.45
        daily = np.where(
            active,
            rng.lognormal(mean=np.log(120_000), sigma=1.0, size=days),
            0.0,
        )
        big = rng.random(days) < 0.02
        daily = daily + np.where(
            big,
            rng.lognormal(mean=np.log(1_500_000), sigma=0.5, size=days),
            0.0,
        )
        return daily * person_level

    # Ăn uống, đi lại hằng ngày, cuối tuần chi nhiều hơn.
    active = rng.random(days) < 0.85
    base = rng.lognormal(mean=np.log(70_000), sigma=0.5, size=days)
    base = base * np.where(weekend, 1.4, 1.0)
    daily = np.where(active, base, 0.0)

    # Thỉnh thoảng có khoản lớn hơn (quần áo, đi chơi).
    extra = rng.random(days) < 0.05
    daily = daily + np.where(extra, rng.uniform(200_000, 800_000, size=days), 0.0)

    if profile == "payday":
        # Tuần đầu tháng vừa nhận lương nên chi gấp đôi.
        early_month = np.array([day.day <= 7 for day in dates])
        daily = daily * np.where(early_month, 2.0, 1.0)

    if profile == "drift":
        # Mức chi tăng dần 40% trong cả giai đoạn.
        daily = daily * np.linspace(1.0, 1.4, days)

    return daily * person_level
