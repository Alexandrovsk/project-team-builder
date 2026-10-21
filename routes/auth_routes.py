from flask import Blueprint, request, jsonify
from models import db, User
from auth import hash_password, verify_password, login_user, logout_user, current_user

bp = Blueprint('auth', __name__, url_prefix='/api/auth')


@bp.post('/login')
def login():
    d = request.get_json() or {}
    login_ = (d.get('login') or '').strip()
    pwd = d.get('password') or ''

    if not login_ or not pwd:
        return jsonify({'error': 'Заполните логин и пароль'}), 400

    user = User.query.filter_by(login=login_).first()
    if not user or not verify_password(pwd, user.password_hash):
        return jsonify({'error': 'Неверный логин или пароль'}), 401

    login_user(user)
    return jsonify(user.to_dict())


@bp.post('/register')
def register():
    d = request.get_json() or {}
    login_ = (d.get('login') or '').strip()
    pwd = d.get('password') or ''
    name = (d.get('full_name') or '').strip()
    group = (d.get('group_name') or '').strip() or None

    if not all([login_, pwd, name]):
        return jsonify({'error': 'Заполните все поля'}), 400
    if len(login_) < 3:
        return jsonify({'error': 'Логин должен быть не короче 3 символов'}), 400
    if len(pwd) < 6:
        return jsonify({'error': 'Пароль должен быть не короче 6 символов'}), 400
    if not group:
        return jsonify({'error': 'Укажите группу'}), 400
    if User.query.filter_by(login=login_).first():
        return jsonify({'error': 'Логин уже занят'}), 400

    # Все новые пользователи — студенты.
    # Роль преподавателя и админа назначает только администратор.
    user = User(
        login=login_,
        password_hash=hash_password(pwd),
        role='student',
        full_name=name,
        group_name=group,
        rating=3,
        is_admin=False
    )
    db.session.add(user)
    db.session.commit()
    login_user(user)
    return jsonify(user.to_dict())


@bp.post('/logout')
def logout():
    logout_user()
    return jsonify({'ok': True})


@bp.get('/me')
def me():
    u = current_user()
    if not u:
        return jsonify({'error': 'Не авторизован'}), 401
    return jsonify(u.to_dict())