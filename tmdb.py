"""جلب بيانات الأفلام والمسلسلات ومنصات المشاهدة من TMDB."""
import html

import httpx

API = "https://api.themoviedb.org/3"
IMG = "https://image.tmdb.org/t/p/w780"

# أسماء مختصرة/مألوفة لبعض المنصات + وسم (هاشتاق)
PROVIDER_TAGS = {
    "Netflix": "نتفليكس",
    "Disney Plus": "ديزني_بلس",
    "Apple TV Plus": "ابل_تي_في",
    "Apple TV": "ابل_تي_في",
    "Amazon Prime Video": "برايم_فيديو",
    "Shahid VIP": "شاهد",
    "OSN+": "OSN",
    "STARZPLAY": "ستارز_بلاي",
    "Max": "ماكس",
    "Crunchyroll": "كرانشي_رول",
}


class TMDB:
    def __init__(self, key: str, region: str = "SA", language: str = "ar"):
        self.region = region.upper()
        self.language = language
        headers, params = {}, {}
        if key.startswith("eyJ"):  # Read Access Token (v4)
            headers["Authorization"] = f"Bearer {key}"
        else:  # API Key (v3)
            params["api_key"] = key
        self.client = httpx.AsyncClient(base_url=API, headers=headers, params=params, timeout=15)

    async def _get(self, path: str, **params) -> dict:
        r = await self.client.get(path, params=params)
        r.raise_for_status()
        return r.json()

    async def search(self, query: str) -> list[dict]:
        data = await self._get("/search/multi", query=query, language=self.language, include_adult="false")
        out = []
        for it in data.get("results", []):
            if it.get("media_type") not in ("movie", "tv"):
                continue
            date = it.get("release_date") or it.get("first_air_date") or ""
            out.append(
                {
                    "type": it["media_type"],
                    "id": it["id"],
                    "title": it.get("title") or it.get("name") or "",
                    "year": date[:4],
                }
            )
        return out[:8]

    async def details(self, kind: str, tmdb_id: int) -> dict:
        d = await self._get(
            f"/{kind}/{tmdb_id}", language=self.language, append_to_response="watch/providers,videos"
        )
        if not d.get("overview"):  # لا يوجد وصف عربي → نجيب الإنجليزي
            en = await self._get(f"/{kind}/{tmdb_id}", language="en-US")
            d["overview"] = en.get("overview", "")
        d["_kind"] = kind
        return d

    def providers(self, d: dict) -> dict[str, list[str]]:
        reg = d.get("watch/providers", {}).get("results", {}).get(self.region, {})
        names = lambda key: [p["provider_name"] for p in sorted(reg.get(key, []), key=lambda p: p.get("display_priority", 99))]
        return {"stream": names("flatrate"), "rent": names("rent"), "buy": names("buy"), "link": reg.get("link", "")}

    @staticmethod
    def poster(d: dict) -> str | None:
        return IMG + d["poster_path"] if d.get("poster_path") else None

    @staticmethod
    def trailer(d: dict) -> str | None:
        for v in d.get("videos", {}).get("results", []):
            if v.get("site") == "YouTube" and v.get("type") == "Trailer":
                return f"https://youtu.be/{v['key']}"
        return None

    def caption(self, d: dict, channel: str = "", limit: int = 1024) -> str:
        """نص المنشور (HTML) — ضمن حد تليجرام لنص الصورة."""
        e = html.escape
        is_movie = d["_kind"] == "movie"
        title = d.get("title") or d.get("name") or ""
        original = d.get("original_title") or d.get("original_name") or ""
        date = d.get("release_date") or d.get("first_air_date") or ""
        genres = "، ".join(g["name"] for g in d.get("genres", []))
        rating = d.get("vote_average") or 0
        prov = self.providers(d)

        head = [f"{'🎬 فيلم' if is_movie else '📺 مسلسل'}: <b>{e(title)}</b>"]
        if original and original != title:
            head.append(f"🔤 {e(original)}")
        if date:
            head.append(f"📅 {date[:4]}")
        if rating:
            head.append(f"⭐ {rating:.1f}/10")
        if genres:
            head.append(f"🎭 {e(genres)}")
        if is_movie and d.get("runtime"):
            h, m = divmod(d["runtime"], 60)
            head.append(f"⏱ {h}س {m}د" if h else f"⏱ {m}د")
        if not is_movie:
            seasons, eps = d.get("number_of_seasons"), d.get("number_of_episodes")
            if seasons:
                head.append(f"🗂 {seasons} مواسم • {eps} حلقة" if eps else f"🗂 {seasons} مواسم")

        where = []
        if prov["stream"]:
            where.append("📍 <b>متوفر على:</b>\n" + "\n".join(f"▫️ {e(p)}" for p in prov["stream"]))
        extra = [p for p in prov["rent"] + prov["buy"] if p not in prov["stream"]]
        if extra:
            where.append("💳 <b>للإيجار/الشراء:</b> " + e("، ".join(dict.fromkeys(extra))))
        if not where:
            where.append("📍 غير متوفر حالياً على المنصات في منطقتك")

        tags = ["#فيلم" if is_movie else "#مسلسل"]
        tags += [f"#{PROVIDER_TAGS[p]}" for p in prov["stream"] if p in PROVIDER_TAGS]
        footer = " ".join(dict.fromkeys(tags))
        if channel:
            footer += f"\n\n📢 {e(channel)}"

        fixed = "\n".join(head) + "\n\n{ov}\n\n" + "\n".join(where) + "\n\n" + footer
        overview = d.get("overview", "").strip()
        room = min(450, limit - len(fixed.replace("{ov}", "")) - len("📝 ") - 5)
        if len(overview) > room:
            overview = overview[: max(room - 1, 0)].rsplit(" ", 1)[0] + "…"
        return fixed.replace("{ov}", f"📝 {e(overview)}" if overview else "").replace("\n\n\n\n", "\n\n")
