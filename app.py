from flask import Flask, render_template, jsonify, request
from config import Config
from models import db

from routes.auth_routes import bp as auth_bp
from routes.directory_routes import bp as dir_bp
from routes.project_routes import bp as project_bp
from routes.team_routes import bp as team_bp
from routes.admin_routes import bp as admin_bp


def create_app():
    app = Flask(__name__, static_folder='static', template_folder='templates')
    app.config.from_object(Config)
    db.init_app(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(dir_bp)
    app.register_blueprint(project_bp)
    app.register_blueprint(team_bp)
    app.register_blueprint(admin_bp)

    @app.route('/')
    def index():
        return render_template('index.html')

    @app.errorhandler(404)
    def nf(e):
        if request.path.startswith('/api/'):
            return jsonify({'error': 'Не найдено'}), 404
        return render_template('index.html')

    with app.app_context():
        db.create_all()

    return app


if __name__ == '__main__':
    app = create_app()
    app.run(debug=True, port=5000)