from flask import Blueprint, request, jsonify, g
from models import db, User
from auth import (
    hash_password, verify_password, login_user, logout_user,
    current_user, auth_required
)

bp = Blueprint('auth', __name__, url_prefix='/api/auth')


# ------------------------------------------------------------------
# ВХОД
# ------------------------------------------------------------------
@bp.post('/login')
def login():
    d = request.get_json() or {}
    login_ = (d.get('login') or '').strip()
    pwd = d.get('password') or ''

    if not login_ or not pwd:
        return jsonify({'error': 'Неверный логин или пароль'}), 401

    user = User.query.filter_by(login=login_).first()
    if not user or not verify_password(pwd, user.password_hash):
        # Обезличенная ошибка: не подсказываем, что именно не так
        return jsonify({'error': 'Неверный логин или пароль'}), 401

    login_user(user)
    return jsonify(user.to_dict())


# ------------------------------------------------------------------
# РЕГИСТРАЦИЯ
# ------------------------------------------------------------------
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

    # Проверка уникальности логина — здесь можно подсказать,
    # потому что это регистрация, а не вход
    if User.query.filter_by(login=login_).first():
        return jsonify({'error': 'Этот логин уже занят. Попробуйте другой.'}), 400

    # Генерируем UID
    uid = User.generate_uid()

    user = User(
        uid=uid,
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


# ------------------------------------------------------------------
# ВЫХОД
# ------------------------------------------------------------------
@bp.post('/logout')
def logout():
    logout_user()
    return jsonify({'ok': True})


# ------------------------------------------------------------------
# ТЕКУЩИЙ ПОЛЬЗОВАТЕЛЬ
# ------------------------------------------------------------------
@bp.get('/me')
@auth_required
def me():
    return jsonify(g.user.to_dict())


# ------------------------------------------------------------------
# РЕДАКТИРОВАНИЕ ПРОФИЛЯ
# ------------------------------------------------------------------
@bp.patch('/profile')
@auth_required
def update_profile():
    u = g.user
    d = request.get_json() or {}

    # Логин
    if 'login' in d:
        new_login = (d.get('login') or '').strip()
        if len(new_login) < 3:
            return jsonify({'error': 'Логин должен быть не короче 3 символов'}), 400
        if new_login != u.login:
            if User.query.filter_by(login=new_login).first():
                return jsonify({'error': 'Этот логин уже занят. Попробуйте другой.'}), 400
            u.login = new_login

    # ФИО
    if 'full_name' in d:
        new_name = (d.get('full_name') or '').strip()
        if not new_name:
            return jsonify({'error': 'ФИО не может быть пустым'}), 400
        u.full_name = new_name

    # Группа (только для студента)
    if 'group_name' in d and u.role == 'student':
        new_group = (d.get('group_name') or '').strip()
        if new_group:
            u.group_name = new_group

    # --- НОВЫЕ ПОЛЯ: КОНТАКТЫ ---
    if 'contact_phone' in d:
        u.contact_phone = (d.get('contact_phone') or '').strip() or None
        
    if 'contact_email' in d:
        u.contact_email = (d.get('contact_email') or '').strip() or None
        
    if 'contact_social' in d:
        u.contact_social = (d.get('contact_social') or '').strip() or None

    db.session.commit()
    return jsonify(u.to_dict())


# ------------------------------------------------------------------
# СМЕНА ПАРОЛЯ
# ------------------------------------------------------------------
@bp.post('/change-password')
@auth_required
def change_password():
    d = request.get_json() or {}
    old_pwd = d.get('old_password') or ''
    new_pwd = d.get('new_password') or ''

    u = g.user
    if not verify_password(old_pwd, u.password_hash):
        return jsonify({'error': 'Неверный старый пароль'}), 400
    if len(new_pwd) < 6:
        return jsonify({'error': 'Новый пароль должен быть не короче 6 символов'}), 400

    u.password_hash = hash_password(new_pwd)
    db.session.commit()
    return jsonify({'ok': True})