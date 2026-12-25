import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"), encoding="utf-8-sig")

from app import create_app

app = create_app()

if __name__ == "__main__":
#    app.run(debug=True)
    app.run(host='0.0.0.0', port=5000, debug=True)