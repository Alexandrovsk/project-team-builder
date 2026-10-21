from flask import Blueprint, request, jsonify, g
from models import db, User, TeamMember, ProjectStudent
from auth import admin_required, hash_password

bp = Blueprint('admin', __name__, url_prefix='/api/admin')


@bp.get('/users')
@admin_required
def list_users():
    users = User.query.order_by(User.id).all()
    return jsonify([u.to_dict() for u in users])


@bp.patch('/users/<int:uid>')
@admin_required
def update_user(uid):
    u = User.query.get(uid)
    if not u:
        return jsonify({'error': 'Пользователь не найден'}), 404

    d = request.get_json() or {}

    # Роль
    if 'role' in d:
        new_role = d['role']
        if new_role not in ('student', 'teacher'):
            return jsonify({'error': 'Недопустимая роль'}), 400
        # Нельзя снять админку с самого себя
        if u.id == g.user.id and new_role != 'teacher':
            return jsonify({'error': 'Нельзя изменить собственную роль'}), 400
        u.role = new_role
        if new_role == 'teacher':
            u.group_name = None
            u.rating = None

    # ФИО
    if 'full_name' in d and d['full_name'].strip():
        u.full_name = d['full_name'].strip()

    # Группа (только студентам)
    if 'group_name' in d and u.role == 'student':
        u.group_name = (d['group_name'] or '').strip() or None

    # Рейтинг (только студентам)
    if 'rating' in d and u.role == 'student':
        try:
            r = int(d['rating'])
            if 1 <= r <= 5:
                u.rating = r
        except (TypeError, ValueError):
            pass

    # Админка (только другим преподавателям, не себе)
    if 'is_admin' in d and u.role == 'teacher' and u.id != g.user.id:
        u.is_admin = bool(d['is_admin'])

    # Пароль
    if 'password' in d and d['password']:
        if len(d['password']) < 6:
            return jsonify({'error': 'Пароль должен быть не короче 6 символов'}), 400
        u.password_hash = hash_password(d['password'])

    db.session.commit()
    return jsonify(u.to_dict())


@bp.delete('/users/<int:uid>')
@admin_required
def delete_user(uid):
    u = User.query.get(uid)
    if not u:
        return jsonify({'error': 'Пользователь не найден'}), 404
    if u.id == g.user.id:
        return jsonify({'error': 'Нельзя удалить свой аккаунт'}), 400

    # Чистим связанные записи
    TeamMember.query.filter_by(student_id=uid).delete()
    ProjectStudent.query.filter_by(student_id=uid).delete()

    db.session.delete(u)
    db.session.commit()
    return jsonify({'ok': True})

