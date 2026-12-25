"""お知らせ（Googleスプレッドシート）・Googleカレンダー編集"""
import os, json, re, traceback
from datetime import date, datetime, timedelta
from functools import wraps
from urllib.parse import quote
from flask import Blueprint, request, jsonify, render_template

google_bp = Blueprint("google_staff", __name__)

SHEETS = "https://sheets.googleapis.com/v4/spreadsheets"
CAL = "https://www.googleapis.com/calendar/v3/calendars"
TAB = os.environ.get("NEWS_SHEET_TAB", "スクール")
TZ = "Asia/Tokyo"


class UserError(Exception):
    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


def _key_info():
    """サービスアカウントの鍵を読み込む（環境変数のJSON文字列／ファイル）"""
    raw = (os.environ.get("GOOGLE_SERVICE_ACCOUNT_JSON") or "").strip().strip("'").strip()
    if raw.startswith("{"):
        text = raw
    else:
        name = (os.environ.get("GOOGLE_SERVICE_ACCOUNT_FILE") or raw or "fujiyamapgs.json").strip().strip("\"'")
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # websystem
        candidates = [name, os.path.join(root, name), os.path.join(os.path.dirname(root), name),
                      os.path.join("/etc/secrets", os.path.basename(name))]
        path = next((p for p in candidates if os.path.isfile(p)), None)
        if not path:
            raise UserError(f"Googleの鍵ファイルが見つかりません: {name}", 500)
        with open(path, encoding="utf-8-sig") as f:
            text = f.read()
    try:
        info = json.loads(text)
        info["private_key"] = info["private_key"].replace("\\n", "\n")
    except (ValueError, KeyError, TypeError, AttributeError):
        raise UserError("Googleの鍵（JSON）の内容が不正です", 500)
    return info


def _session():
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession
    scopes = ["https://www.googleapis.com/auth/spreadsheets",
              "https://www.googleapis.com/auth/calendar.events"]
    cred = service_account.Credentials.from_service_account_info(_key_info(), scopes=scopes)
    return AuthorizedSession(cred)

def _env(name):
    v = os.environ.get(name)
    if not v:
        raise UserError(f"環境変数 {name} が未設定です", 500)
    return v


def _call(method, url, **kw):
    r = _session().request(method, url, timeout=20, **kw)
    if r.status_code >= 400:
        print("[google]", r.status_code, r.text)
        raise UserError(f"Google APIエラー（{r.status_code}）", 502)
    return r.json() if r.content else {}


def api(fn):
    @wraps(fn)
    def wrap(*a, **kw):
        try:
            if request.method != "GET" and not request.is_json:
                raise UserError("JSONで送信してください", 415)
            return jsonify(fn(*a, **kw))
        except UserError as e:
            return jsonify({"error": str(e)}), e.status
        except Exception as e:
            traceback.print_exc()
            return jsonify({"error": f"処理に失敗しました（{type(e).__name__}: {e}）"}), 500
    return wrap

# ── お知らせ ─────────────────────────────
def _col(i):
    s = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def _sheet():
    sid = _env("NEWS_SPREADSHEET_ID")
    values = _call("GET", f"{SHEETS}/{sid}/values/{quote(TAB)}").get("values", [])
    head = [str(h).strip() for h in (values[0] if values else [])]
    if "日付" not in head or "内容" not in head:
        raise UserError(f"「{TAB}」タブの1行目に「日付」「内容」が必要です", 500)
    return sid, values, head.index("日付"), head.index("内容")


def _cell(row, i):
    return row[i] if i < len(row) else ""


def _safe(text):
    return "'" + text if text[:1] in ("=", "+", "-", "@", "'") else text


def _input():
    d = request.get_json() or {}
    day, body = (d.get("date") or "").strip(), (d.get("content") or "").strip()
    if not day or not body:
        raise UserError("日付と内容を入力してください")
    return d, day, body


def _check_row(values, row, d, ci, bi):
    """他の人の編集で行がずれていないか確認"""
    cur = values[row - 1] if 2 <= row <= len(values) else None
    if cur is None or _cell(cur, ci) != d.get("orig_date") or _cell(cur, bi) != d.get("orig_content"):
        raise UserError("シートが更新されています。再読み込みしてください", 409)


@google_bp.route("/apply_news")
def news_page():
    return render_template("お知らせ.html")


@google_bp.route("/api/news")
@api
def news_list():
    _, values, ci, bi = _sheet()
    items = [{"row": n, "date": _cell(r, ci), "content": _cell(r, bi)}
             for n, r in enumerate(values[1:], start=2) if _cell(r, ci) or _cell(r, bi)]

    def key(x):
        m = re.match(r"\s*(\d{4})\D+(\d{1,2})\D+(\d{1,2})", x["date"])
        return tuple(map(int, m.groups())) if m else (0, 0, 0)

    return {"items": sorted(items, key=key, reverse=True)}


@google_bp.route("/api/news", methods=["POST"])
@api
def news_add():
    _, day, body = _input()
    sid, _v, ci, bi = _sheet()
    row = [""] * (max(ci, bi) + 1)
    row[ci], row[bi] = day, _safe(body)
    _call("POST", f"{SHEETS}/{sid}/values/{quote(TAB)}:append",
          params={"valueInputOption": "USER_ENTERED"}, json={"values": [row]})
    return {"status": "ok"}


@google_bp.route("/api/news/<int:row>", methods=["PUT"])
@api
def news_update(row):
    d, day, body = _input()
    sid, values, ci, bi = _sheet()
    _check_row(values, row, d, ci, bi)
    data = [{"range": f"'{TAB}'!{_col(ci)}{row}", "values": [[day]]},
            {"range": f"'{TAB}'!{_col(bi)}{row}", "values": [[_safe(body)]]}]
    _call("POST", f"{SHEETS}/{sid}/values:batchUpdate",
          json={"valueInputOption": "USER_ENTERED", "data": data})
    return {"status": "ok"}


@google_bp.route("/api/news/<int:row>", methods=["DELETE"])
@api
def news_delete(row):
    d = request.get_json() or {}
    sid, values, ci, bi = _sheet()
    _check_row(values, row, d, ci, bi)
    meta = _call("GET", f"{SHEETS}/{sid}", params={"fields": "sheets.properties"})
    gid = next(s["properties"]["sheetId"] for s in meta["sheets"] if s["properties"]["title"] == TAB)
    _call("POST", f"{SHEETS}/{sid}:batchUpdate", json={"requests": [{"deleteDimension": {
        "range": {"sheetId": gid, "dimension": "ROWS", "startIndex": row - 1, "endIndex": row}}}]})
    return {"status": "ok"}


# ── カレンダー ───────────────────────────
def _events_url(event_id=None):
    url = f"{CAL}/{quote(_env('GCAL_ID'), safe='')}/events"
    return f"{url}/{quote(event_id, safe='')}" if event_id else url


def _event_body():
    d = request.get_json() or {}
    title = (d.get("title") or "").strip()
    if not title:
        raise UserError("タイトルを入力してください")
    try:
        sd = date.fromisoformat(d["start_date"])
        ed = date.fromisoformat(d.get("end_date") or d["start_date"])
        if d.get("all_day"):
            if ed < sd:
                raise UserError("終了日が開始日より前です")
            start = {"date": sd.isoformat(), "dateTime": None, "timeZone": None}
            end = {"date": (ed + timedelta(days=1)).isoformat(), "dateTime": None, "timeZone": None}
        else:
            s = datetime.fromisoformat(f"{sd}T{d['start_time']}")
            e = datetime.fromisoformat(f"{ed}T{d['end_time']}")
            if e <= s:
                raise UserError("終了は開始より後にしてください")
            start = {"dateTime": s.isoformat(), "timeZone": TZ, "date": None}
            end = {"dateTime": e.isoformat(), "timeZone": TZ, "date": None}
    except (KeyError, ValueError):
        raise UserError("日時を正しく入力してください")
    return {"summary": title, "start": start, "end": end,
            "location": d.get("location") or "", "description": d.get("description") or ""}


def _clean(body):
    """新規登録では null を送らない"""
    for k in ("start", "end"):
        body[k] = {a: b for a, b in body[k].items() if b is not None}
    return body


@google_bp.route("/apply_gcal")
def gcal_page():
    return render_template("カレンダー.html")


@google_bp.route("/api/gcal/events")
@api
def gcal_list():
    try:
        y, m = int(request.args["year"]), int(request.args["month"])
        first = date(y, m, 1)
    except (KeyError, ValueError):
        raise UserError("年月が不正です")
    nxt = date(y + (m == 12), m % 12 + 1, 1)
    params = {"timeMin": f"{first}T00:00:00+09:00", "timeMax": f"{nxt}T00:00:00+09:00",
              "singleEvents": "true", "orderBy": "startTime", "maxResults": 2500, "timeZone": TZ}
    items = []
    while True:
        res = _call("GET", _events_url(), params=params)
        for ev in res.get("items", []):
            s, e = ev.get("start", {}), ev.get("end", {})
            all_day = "date" in s
            if all_day:
                sd, st = s["date"], ""
                ed, et = (date.fromisoformat(e["date"]) - timedelta(days=1)).isoformat(), ""
            else:
                sd, st = s["dateTime"][:10], s["dateTime"][11:16]
                ed, et = e["dateTime"][:10], e["dateTime"][11:16]
            items.append({"id": ev["id"], "title": ev.get("summary", "（無題）"), "all_day": all_day,
                          "start_date": sd, "start_time": st, "end_date": ed, "end_time": et,
                          "location": ev.get("location", ""), "description": ev.get("description", "")})
        if not res.get("nextPageToken"):
            return {"items": items}
        params["pageToken"] = res["nextPageToken"]


@google_bp.route("/api/gcal/events", methods=["POST"])
@api
def gcal_add():
    _call("POST", _events_url(), json=_clean(_event_body()))
    return {"status": "ok"}


@google_bp.route("/api/gcal/events/<event_id>", methods=["PUT"])
@api
def gcal_update(event_id):
    _call("PATCH", _events_url(event_id), json=_event_body())
    return {"status": "ok"}


@google_bp.route("/api/gcal/events/<event_id>", methods=["DELETE"])
@api
def gcal_delete(event_id):
    _call("DELETE", _events_url(event_id))
    return {"status": "ok"}
