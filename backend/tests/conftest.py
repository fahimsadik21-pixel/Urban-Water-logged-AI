"""Shared pytest fixtures for full-suite isolation."""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def reset_auth_rate_limiter():
    """Keep per-IP TestClient login rate limits isolated across tests."""
    from backend.app.api.v1 import routes_auth

    routes_auth._login_attempts.clear()
    yield
    routes_auth._login_attempts.clear()
