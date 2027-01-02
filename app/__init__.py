import hashlib
import os
from flask import Flask
from .db import init_db

def create_app():
    app = Flask(__name__)

    # --- 🔵 ここから修正 ---
    # 1. あなたのローカルPostgreSQL設定
    # LOCAL_DB_URL = "postgresql://postgres:1234@localhost:5432/fujiparasystem"
    # LOCAL_DB_URL = "postgresql://postgres:1234@127.0.0.1:5433/fujiparasystem"
    LOCAL_DB_URL = "postgresql://postgres:1234@localhost:5433/fujiparasystem"
    
    # 2. Render上の環境変数 DATABASE_URL を取得。なければローカル用を使う
    database_url = os.environ.get('DATABASE_URL', LOCAL_DB_URL)

    # 3. SQLAlchemy 1.4以降での postgres:// 互換性対応
    if database_url.startswith("postgres://"):
        database_url = database_url.replace("postgres://", "postgresql://", 1)

    app.config["SQLALCHEMY_DATABASE_URI"] = database_url
    # --- 🔵 ここまで修正 ---

    # --- Pooler接続対策
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        'pool_pre_ping': True,
        'pool_recycle': 300,
        'pool_timeout': 30,
        'pool_size': 5,
        'max_overflow': 2,
    }

# 🔵 ここを追加
#    app.config["SQLALCHEMY_DATABASE_URI"] = "postgresql://fujiparasystem_user:G5ZJlhQMw7xD1Yq1uzqjoo9fu30HvKD5@dpg-d6enn2cr85hc73frbvrg-a/fujiparasystem"
    # app.config["SQLALCHEMY_DATABASE_URI"] = "postgresql://postgres:1234@localhost:5432/fujiparasystem"

    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    # --- ログイン状態（session）の署名キー
    # 環境変数 SECRET_KEY が無い場合は DB接続文字列から生成（再起動しても同じ値になる）
    app.config["SECRET_KEY"] = (
        os.environ.get("SECRET_KEY")
        or hashlib.sha256(f"fujiyamapgs:{database_url}".encode()).hexdigest()
    )
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

    init_db(app)

    # member_routes（CRUD・申込・申請）
    from .routes.member_routes import member_bp
    app.register_blueprint(member_bp)

    # member_mail_routes（メール送信API）
    from .routes.member_mail_routes import member_mail_bp
    app.register_blueprint(member_mail_bp)

    # member_schedule（APScheduler 日次バッチ）
    from .routes.member_schedule import init_member_scheduler
    init_member_scheduler(app)   # 毎日 00:05 に期限チェック・ビジター自動変更

    from .routes.experience_routes import experience_bp
    app.register_blueprint(experience_bp)

    # app/__init__.py または app.py
    from .routes.io_flight_routes import io_bp
    app.register_blueprint(io_bp)
    
    from .routes.contract_routes import contract_bp
    app.register_blueprint(contract_bp)

    from .routes.work_contract_routes import work_bp, init_scheduler
    app.register_blueprint(work_bp)
    init_scheduler(app)   # 毎月1日0時に古いデータを自動削除

    from .routes.config_routes import config_bp
    app.register_blueprint(config_bp)

    from .routes.exp_resv_routes import exp_bp
    app.register_blueprint(exp_bp)

    from .routes.exp_status_routes import exp_status_bp
    app.register_blueprint(exp_status_bp)
    
    from .routes.staff_manage_routes import staff_manage_bp
    app.register_blueprint(staff_manage_bp)

    from .routes.google_routes import google_bp
    app.register_blueprint(google_bp)

    from .routes.tour_booking_routes import tour_bp
    app.register_blueprint(tour_bp)

    # moving_class_routes（移動教室申込：会員ログイン＋カレンダー閲覧）
    from .routes.moving_class_routes import moving_class_bp
    app.register_blueprint(moving_class_bp)

    return app
