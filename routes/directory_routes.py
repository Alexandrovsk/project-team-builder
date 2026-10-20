from flask import Blueprint, jsonify
from models import db, User
from auth import auth_required, role_required

bp = Blueprint('directory', __name__, url_prefix='/api')


@bp.get('/roles')
def roles():
    return jsonify(['Проект менеджер','Аналитик','Проектировщик','Разработчик','Тестировщик'])


@bp.get('/groups')
@auth_required
def groups():
    rows = db.session.query(User.group_name).filter(
        User.role == 'student', User.group_name.isnot(None)
    ).distinct().order_by(User.group_name).all()
    return jsonify([r[0] for r in rows])


@bp.get('/students')
@role_required('teacher')
def students():
    rows = User.query.filter_by(role='student').order_by(User.group_name, User.full_name).all()
    return jsonify([u.to_dict() for u in rows])