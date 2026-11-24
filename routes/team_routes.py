from flask import Blueprint, request, jsonify, g
from models import db, Team, TeamMember, Project, ProjectStudent, User, Notification
from auth import role_required

bp = Blueprint('teams', __name__, url_prefix='/api/projects/<int:pid>/teams')


def _check(pid):
    """Проект должен принадлежать текущему преподавателю."""
    return Project.query.filter_by(id=pid, teacher_id=g.user.id).first()


@bp.post('')
@role_required('teacher')
def create_team(pid):
    """Создать основную команду проекта (только одну)."""
    if not _check(pid):
        return jsonify({'error': 'Проект не найден'}), 404
    
    # Проверяем, есть ли уже команда в этом проекте
    existing_team = Team.query.filter_by(project_id=pid).first()
    if existing_team:
        return jsonify({'error': 'В проекте уже есть команда. Можно создать только одну.'}), 400
        
    t = Team(project_id=pid, name='Основная команда')
    db.session.add(t)
    db.session.commit()
    return jsonify({'id': t.id, 'name': t.name})


@bp.delete('/<int:tid>')
@role_required('teacher')
def delete_team(pid, tid):
    """Удалить команду целиком (очистить состав)."""
    if not _check(pid):
        return jsonify({'error': 'Проект не найден'}), 404
    t = Team.query.filter_by(id=tid, project_id=pid).first()
    if not t:
        return jsonify({'error': 'Команда не найдена'}), 404
        
    # Сначала удаляем участников, чтобы не нарушать ForeignKey в PostgreSQL
    TeamMember.query.filter_by(team_id=t.id).delete()
    db.session.delete(t)
    db.session.commit()
    return jsonify({'ok': True})


@bp.post('/<int:tid>/members')
@role_required('teacher')
def add_member(pid, tid):
    """Добавить студента в команду."""
    project = _check(pid)
    if not project:
        return jsonify({'error': 'Проект не найден'}), 404
    
    t = Team.query.filter_by(id=tid, project_id=pid).first()
    if not t:
        return jsonify({'error': 'Команда не найдена'}), 404

    d = request.get_json() or {}
    sid = d.get('studentId')
    role = d.get('role') or 'Разработчик'
    if not sid:
        return jsonify({'error': 'Не указан студент'}), 400

    ps = ProjectStudent.query.filter_by(project_id=pid, student_id=sid).first()
    if not ps:
        return jsonify({'error': 'Студент не участвует в проекте'}), 400

    # Если студент уже в этой команде (меняем роль)
    old = TeamMember.query.filter_by(team_id=tid, student_id=sid).first()
    if old:
        old.role = role
    else:
        # Проверяем, не в другой ли он команде (на всякий случай, хотя команда одна)
        old_any = TeamMember.query.join(Team).filter(
            Team.project_id == pid,
            TeamMember.student_id == sid
        ).first()
        if old_any:
            db.session.delete(old_any)
            db.session.flush()
        db.session.add(TeamMember(team_id=tid, student_id=sid, role=role))
    
    # Уведомление студенту
    db.session.add(Notification(
        user_id=sid,
        title='Вы в команде!',
        message=f'Преподаватель добавил вас в команду проекта «{project.title}» с ролью «{role}».'
    ))
    
    db.session.commit()
    return jsonify({'ok': True})


@bp.delete('/<int:tid>/members/<int:sid>')
@role_required('teacher')
def remove_member(pid, tid, sid):
    """Убрать студента из команды (он вернётся в нераспределённые)."""
    if not _check(pid):
        return jsonify({'error': 'Проект не найден'}), 404
    tm = TeamMember.query.filter_by(team_id=tid, student_id=sid).first()
    if tm:
        db.session.delete(tm)
        db.session.commit()
    return jsonify({'ok': True})


@bp.patch('/<int:tid>/members/<int:sid>')
@role_required('teacher')
def change_role(pid, tid, sid):
    """Сменить роль участника."""
    project = _check(pid)
    if not project:
        return jsonify({'error': 'Проект не найден'}), 404
    
    d = request.get_json() or {}
    new_role = d.get('role')
    tm = TeamMember.query.filter_by(team_id=tid, student_id=sid).first()
    if not tm:
        return jsonify({'error': 'Участник не найден'}), 404
    
    tm.role = new_role
    
    # Уведомление студенту о смене роли
    db.session.add(Notification(
        user_id=sid,
        title='Смена роли',
        message=f'В проекте «{project.title}» ваша роль изменена на «{new_role}».'
    ))
    
    db.session.commit()
    return jsonify({'ok': True})