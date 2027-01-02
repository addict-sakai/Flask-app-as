"""
app/routes/moving_class_routes.py
移動教室申込：会員ログイン＋Googleカレンダー閲覧

    GET  /apply_mclass          : 画面（開くたびにログインし直す）
    POST /api/mclass/login      : 会員番号＋携帯下4桁（会員更新と同じ確認）
    POST /api/mclass/login_qr   : 会員証のQRコード（UUID）
    GET  /api/mclass/events     : 予定一覧（ログイン済みの会員のみ・閲覧専用）
"""
import uuid
from functools import wraps
from flask import Blueprint, jsonify, render_template, request, session
from app.models.member import Member
from app.routes.google_routes import gcal_list
from app.routes.member_routes import verify_pass

moving_class_bp = Blueprint("moving_class", __name__)

_KEY = "mclass_member_id"
_LOGIN_STATUS = ("active", "visitor", "pending")   # 会員更新の氏名検索と同じ対象


def _login(member):
    if not member:
        return jsonify({"error": "会員が見つかりません"}), 404
    if member.member_status not in _LOGIN_STATUS:
        return jsonify({"error": "ログインできません。スタッフにお声がけください。"}), 403
    session[_KEY] = member.id
    return jsonify({"full_name": member.full_name})


def login_required(fn):
    @wraps(fn)
    def wrap(*a, **kw):
        if not session.get(_KEY):
            return jsonify({"error": "ログインしてください"}), 401
        return fn(*a, **kw)
    return wrap


@moving_class_bp.route("/apply_mclass")
def mclass_page():
    session.pop(_KEY, None)   # 共用端末で前の人のログインを残さない
    return render_template("移動教室.html")


@moving_class_bp.route("/api/mclass/login", methods=["POST"])
def mclass_login():
    result = verify_pass()
    if isinstance(result, tuple):   # 認証エラー（レスポンス, ステータス）
        return result
    number = request.get_json()["member_number"].strip()
    return _login(Member.query.filter_by(member_number=number).first())


@moving_class_bp.route("/api/mclass/login_qr", methods=["POST"])
def mclass_login_qr():
    data = request.get_json(silent=True) or {}
    try:
        key = uuid.UUID(str(data.get("uuid")))
    except ValueError:
        return jsonify({"error": "QRコードが正しくありません"}), 400
    return _login(Member.query.filter_by(uuid=str(key)).first())


@moving_class_bp.route("/api/mclass/events")
@login_required
def mclass_events():
    return gcal_list()
