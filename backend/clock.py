"""Time helpers. Timestamps are stored in UTC; "today" and rush hours follow Chandigarh time."""
from datetime import datetime, timedelta, timezone

IST_OFFSET = timedelta(hours=5, minutes=30)


def utcnow() -> datetime:
    """Current UTC time without a timezone attached, which is how SQLite stores it."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def local_hour() -> int:
    return (utcnow() + IST_OFFSET).hour


def today_start_utc() -> datetime:
    """Midnight in Chandigarh, expressed in UTC."""
    local_midnight = (utcnow() + IST_OFFSET).replace(hour=0, minute=0, second=0, microsecond=0)
    return local_midnight - IST_OFFSET
