from functools import wraps
from flask import session, jsonify, g
from werkzeug.security import generate_password_hash, check_password_hash
from models import db, User


def hash_password(pwd): return generate_password_hash(pwd)
def verify_password(pwd, h): return check_password_hash(h, pwd)


def login_user(user):
    session['uid'] = user.id
    session['role'] = user.role


def logout_user():
    session.clear()


def current_user():
    uid = session.get('uid')
    return db.session.get(User, uid) if uid else None


def auth_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = current_user()
        if not user:
            return jsonify({'error': 'Не авторизован'}), 401
        g.user = user
        return fn(*args, **kwargs)
    return wrapper


def role_required(*roles):
    def deco(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = current_user()
            if not user:
                return jsonify({'error': 'Не авторизован'}), 401
            if user.role not in roles:
                return jsonify({'error': 'Нет доступа'}), 403
            g.user = user
            return fn(*args, **kwargs)
        return wrapper
    return deco

def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = current_user()
        if not user:
            return jsonify({'error': 'Не авторизован'}), 401
        if user.role != 'teacher' or not user.is_admin:
            return jsonify({'error': 'Нет доступа'}), 403
        g.user = user
        return fn(*args, **kwargs)
    return wrapper