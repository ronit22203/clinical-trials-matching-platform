"""Rate-limit decisions for the hosted demo."""

from src.demo_limits import WindowLimiter


def test_disabled_limits_always_allow() -> None:
    limiter = WindowLimiter()

    decision = limiter.hit("query", "10.0.0.1", per_minute=0, per_day=0, now=1_000.0)

    assert decision.allowed is True


def test_minute_window_blocks_the_next_call() -> None:
    limiter = WindowLimiter()

    first = limiter.hit("query", "10.0.0.1", per_minute=1, per_day=0, now=1_000.0)
    second = limiter.hit("query", "10.0.0.1", per_minute=1, per_day=0, now=1_010.0)

    assert first.allowed is True
    assert second.allowed is False
    assert second.window == "minute"
    assert second.retry_after_seconds == 60


def test_minute_window_reopens_after_sixty_seconds() -> None:
    limiter = WindowLimiter()
    limiter.hit("query", "10.0.0.1", per_minute=1, per_day=0, now=1_000.0)

    decision = limiter.hit("query", "10.0.0.1", per_minute=1, per_day=0, now=1_061.0)

    assert decision.allowed is True


def test_day_window_is_independent_of_the_minute_window() -> None:
    limiter = WindowLimiter()
    limiter.hit("query", "10.0.0.1", per_minute=0, per_day=1, now=1_000.0)

    decision = limiter.hit("query", "10.0.0.1", per_minute=0, per_day=1, now=1_200.0)

    assert decision.allowed is False
    assert decision.window == "day"


def test_identities_do_not_share_a_budget() -> None:
    limiter = WindowLimiter()
    limiter.hit("query", "10.0.0.1", per_minute=1, per_day=0, now=1_000.0)

    decision = limiter.hit("query", "10.0.0.2", per_minute=1, per_day=0, now=1_000.0)

    assert decision.allowed is True
