import time

from flask import Flask, render_template, request
from werkzeug.middleware.proxy_fix import ProxyFix

from config import Config
from magic import auth_bp, magic_bp


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)
    app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0
    asset_version = str(int(time.time()))

    app.wsgi_app = ProxyFix(  # type: ignore[method-assign]
        app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1
    )

    @app.context_processor
    def inject_asset_version():
        return {"asset_v": asset_version}

    @app.after_request
    def disable_stale_static_cache(response):
        if request.path.startswith("/static/"):
            response.headers["Cache-Control"] = "no-cache, must-revalidate"
        return response

    @app.route("/")
    def index():
        return render_template("index.html")

    app.register_blueprint(auth_bp)
    app.register_blueprint(magic_bp)

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True)