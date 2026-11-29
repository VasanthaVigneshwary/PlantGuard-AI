import sys
import os
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@127.0.0.1:1/test?connect_timeout=1")
from upload_rate_limit import SlidingWindowRateLimiter


class UploadRateLimitTests(unittest.TestCase):
    def test_sliding_window_allows_limit_then_returns_retry_delay(self):
        limiter = SlidingWindowRateLimiter(limit=2, window_seconds=10)
        self.assertEqual(limiter.check("ip", now=0), (True, 0))
        self.assertEqual(limiter.check("ip", now=1), (True, 0))
        allowed, retry_after = limiter.check("ip", now=2)
        self.assertFalse(allowed)
        self.assertEqual(retry_after, 8)

    def test_expired_upload_events_are_removed(self):
        limiter = SlidingWindowRateLimiter(limit=1, window_seconds=10)
        self.assertTrue(limiter.check("ip", now=0)[0])
        self.assertTrue(limiter.check("ip", now=10)[0])

    def test_distinct_clients_have_independent_buckets(self):
        limiter = SlidingWindowRateLimiter(limit=1, window_seconds=10)
        self.assertTrue(limiter.check("first", now=0)[0])
        self.assertTrue(limiter.check("second", now=0)[0])

    def test_invalid_limits_are_rejected(self):
        with self.assertRaises(ValueError):
            SlidingWindowRateLimiter(limit=0)

if __name__ == "__main__":
    unittest.main()
