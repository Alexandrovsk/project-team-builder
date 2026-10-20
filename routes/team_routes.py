from flask import Blueprint, request, jsonify, g
from models import db, Team, TeamMember, Project
from auth import role_required

bp = Blueprint('teams', __name__, url_prefix='/api/projects/<int:pid>/teams')


def _check(pid):
    return Project.query.filter_by(id=pid, teacher_id=g.user.id).first()


@bp.post('/<int:tid>/members')
@role_required('teacher')
def add_member(pid, tid):
    if not _check(pid): return jsonify({'error': 'Проект не найден'}), 404
    t = Team.query.filter_by(id=tid, project_id=pid).first()
    if not t: return jsonify({'error': 'Команда не найдена'}), 404
    d = request.get_json() or {}
    sid, role = d.get('studentId'), d.get('role') or 'Разработчик'
    if TeamMember.query.filter_by(team_id=tid, student_id=sid).first():
        return jsonify({'error': 'Студент уже в команде'}), 400
    db.session.add(TeamMember(team_id=tid, student_id=sid, role=role))
    db.session.commit()
    return jsonify({'ok': True})


@bp.delete('/<int:tid>/members/<int:sid>')
@role_required('teacher')
def remove_member(pid, tid, sid):
    if not _check(pid): return jsonify({'error': 'Проект не найден'}), 404
    tm = TeamMember.query.filter_by(team_id=tid, student_id=sid).first()
    if tm:
        db.session.delete(tm); db.session.commit()
    return jsonify({'ok': True})


@bp.patch('/<int:tid>/members/<int:sid>')
@role_required('teacher')
def change_role(pid, tid, sid):
    if not _check(pid): return jsonify({'error': 'Проект не найден'}), 404
    d = request.get_json() or {}
    tm = TeamMember.query.filter_by(team_id=tid, student_id=sid).first()
    if not tm: return jsonify({'error': 'Участник не найден'}), 404
    tm.role = d.get('role')
    db.session.commit()
    return jsonify({'ok': True})