from flask import Blueprint, request, jsonify, g
from models import db, User, ProjectStudent, TeamMember, Team
from auth import auth_required, role_required

bp = Blueprint('directory', __name__, url_prefix='/api')


@bp.get('/roles')
def roles():
    return jsonify(['Проект менеджер', 'Аналитик', 'Проектировщик', 'Разработчик', 'Тестировщик'])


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


@bp.get('/students/<int:sid>/profile')
@auth_required
def student_profile(sid):
    u = User.query.get(sid)
    if not u or u.role != 'student':
        return jsonify({'error': 'Студент не найден'}), 404

    # Студент может смотреть только участников своей команды (в любом проекте)
    if g.user.role == 'student' and g.user.id != sid:
        allowed = False
        my_parts = ProjectStudent.query.filter_by(student_id=g.user.id).all()
        for ps in my_parts:
            p = ps.project
            tm_self = TeamMember.query.join(Team).filter(
                Team.project_id == p.id, TeamMember.student_id == g.user.id
            ).first()
            tm_target = TeamMember.query.join(Team).filter(
                Team.project_id == p.id, TeamMember.student_id == sid
            ).first()
            if tm_self and tm_target and tm_self.team_id == tm_target.team_id:
                allowed = True
                break
        if not allowed:
            return jsonify({'error': 'Нет доступа'}), 403

    ps_list = ProjectStudent.query.filter_by(student_id=sid).all()
    projects = []
    for ps in ps_list:
        p = ps.project
        tm = TeamMember.query.join(Team).filter(
            Team.project_id == p.id, TeamMember.student_id == sid
        ).first()
        my_team = None
        if tm:
            members = TeamMember.query.filter_by(team_id=tm.team_id).all()
            my_team = {
                'name': tm.team.name,
                'role': tm.role,
                'members': [{
                    'id': m.student.id,
                    'full_name': m.student.full_name,
                    'group_name': m.student.group_name,
                    'role': m.role
                } for m in members]
            }
        projects.append({
            'id': p.id,
            'title': p.title,
            'status': p.status,
            'semester': p.semester,
            'year': p.year,
            'myTeam': my_team
        })

    projects.sort(key=lambda x: (-x['year'], -x['semester']))
    return jsonify({
        'student': {
            'id': u.id,
            'full_name': u.full_name,
            'group_name': u.group_name,
            'rating': u.rating,
            'contact_phone': u.contact_phone,
            'contact_email': u.contact_email,
            'contact_social': u.contact_social
        },
        'history': projects
    })