"""تخزين المستخدمين والإحصائيات في SQLite."""
import sqlite3
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo


class Stats:
    def __init__(self, path: str = "bot.db", tz: str = "Asia/Riyadh"):
        self.tz = ZoneInfo(tz)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, first_name TEXT, username TEXT,
                joined TEXT NOT NULL, last_seen TEXT NOT NULL, searches INTEGER DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS views (
                kind TEXT, tmdb_id INTEGER, title TEXT, at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS posts (
                kind TEXT, tmdb_id INTEGER, title TEXT, at TEXT NOT NULL
            );
            """
        )
        self.db.commit()

    def _now(self) -> str:
        return datetime.now(self.tz).strftime("%Y-%m-%d %H:%M:%S")

    def _since(self, days: int) -> str:
        """بداية اليوم قبل (days-1) أيام — days=1 يعني اليوم."""
        start = datetime.now(self.tz).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days - 1)
        return start.strftime("%Y-%m-%d %H:%M:%S")

    def touch(self, user_id: int, first_name: str, username: str | None) -> None:
        now = self._now()
        self.db.execute(
            """INSERT INTO users (id, first_name, username, joined, last_seen) VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET first_name=excluded.first_name,
               username=excluded.username, last_seen=excluded.last_seen""",
            (user_id, first_name, username, now, now),
        )
        self.db.commit()

    def search(self, user_id: int) -> None:
        self.db.execute("UPDATE users SET searches = searches + 1 WHERE id = ?", (user_id,))
        self.db.commit()

    def view(self, kind: str, tmdb_id: int, title: str) -> None:
        self.db.execute("INSERT INTO views VALUES (?, ?, ?, ?)", (kind, tmdb_id, title, self._now()))
        self.db.commit()

    def post(self, kind: str, tmdb_id: int, title: str) -> None:
        self.db.execute("INSERT INTO posts VALUES (?, ?, ?, ?)", (kind, tmdb_id, title, self._now()))
        self.db.commit()

    def summary(self) -> dict:
        q = lambda sql, *a: self.db.execute(sql, a).fetchone()[0] or 0
        today, week, month = self._since(1), self._since(7), self._since(30)
        return {
            "total": q("SELECT COUNT(*) FROM users"),
            "new_today": q("SELECT COUNT(*) FROM users WHERE joined >= ?", today),
            "new_week": q("SELECT COUNT(*) FROM users WHERE joined >= ?", week),
            "new_month": q("SELECT COUNT(*) FROM users WHERE joined >= ?", month),
            "active_today": q("SELECT COUNT(*) FROM users WHERE last_seen >= ?", today),
            "active_week": q("SELECT COUNT(*) FROM users WHERE last_seen >= ?", week),
            "searches": q("SELECT SUM(searches) FROM users"),
            "posts": q("SELECT COUNT(*) FROM posts"),
            "top": self.db.execute(
                "SELECT title, COUNT(*) c FROM views WHERE at >= ? GROUP BY kind, tmdb_id ORDER BY c DESC LIMIT 5",
                (week,),
            ).fetchall(),
            "daily": [
                (d, q("SELECT COUNT(*) FROM users WHERE substr(joined,1,10) = ?", d))
                for d in (
                    (datetime.now(self.tz) - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(6, -1, -1)
                )
            ],
        }
