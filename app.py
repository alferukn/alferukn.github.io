from flask import Flask, render_template
from werkzeug.middleware.proxy_fix import ProxyFix

from config import Config
from magic import auth_bp, magic_bp


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    app.wsgi_app = ProxyFix(  # type: ignore[method-assign]
        app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1
    )

    @app.route("/")
    def index():
        return render_template("index.html")

    app.register_blueprint(auth_bp)
    app.register_blueprint(magic_bp)

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(debug=True)