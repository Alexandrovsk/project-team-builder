from flask import Blueprint, request, jsonify, g
from models import db, User, Project, ProjectStudent, Survey, Team, TeamMember, Notification, ProjectHistory
from auth import auth_required, role_required
from algorithm import distribute
import json

bp = Blueprint('projects', __name__, url_prefix='/api/projects')


def _find_conflicts(student_ids, semester, year, exclude_pid=None):
    if not student_ids:
        return []
    q = ProjectStudent.query.join(Project).filter(
        ProjectStudent.student_id.in_(student_ids),
        Project.semester == semester,
        Project.year == year,
        Project.status != 'finished'
    )
    if exclude_pid is not None:
        q = q.filter(Project.id != exclude_pid)
    rows = q.all()
    conflicts = []
    seen = set()
    for ps in rows:
        if ps.student_id in seen:
            continue
        seen.add(ps.student_id)
        conflicts.append({
            'student_id': ps.student_id,
            'student_name': ps.student.full_name,
            'project_id': ps.project_id,
            'project_title': ps.project.title,
            'semester': ps.project.semester,
            'year': ps.project.year,
            'teacher_id': ps.project.teacher_id,
            'is_own': ps.project.teacher_id == g.user.id
        })
    return conflicts


@bp.get('/my')
@auth_required
def my_project():
    if g.user.role == 'teacher':
        rows = Project.query.filter_by(teacher_id=g.user.id).order_by(Project.id.desc()).all()
        return jsonify([p.to_dict() for p in rows])

    ps = ProjectStudent.query.filter_by(student_id=g.user.id).order_by(ProjectStudent.id.desc()).first()
    tm = TeamMember.query.filter_by(student_id=g.user.id).order_by(TeamMember.id.desc()).first()

    project = None
    if tm:
        project = Project.query.get(tm.team.project_id)
    elif ps:
        project = Project.query.get(ps.project_id)
    if not project:
        return jsonify(None)

    survey = Survey.query.filter_by(project_id=project.id, student_id=g.user.id).first()

    team_member = TeamMember.query.join(Team).filter(
        Team.project_id == project.id, TeamMember.student_id == g.user.id
    ).first()
    my_team = None
    if team_member:
        members = TeamMember.query.filter_by(team_id=team_member.team_id).all()
        my_team = {
            'id': team_member.team_id, 'name': team_member.team.name,
            'role': team_member.role,
            'members': [{
                'id': m.student.id, 'full_name': m.student.full_name,
                'group_name': m.student.group_name, 'role': m.role,
                'contact_phone': m.student.contact_phone,
                'contact_email': m.student.contact_email,
                'contact_social': m.student.contact_social
            } for m in members]
        }

    ps_rec = ProjectStudent.query.filter_by(project_id=project.id, student_id=g.user.id).first()
    return jsonify({
        'id': project.id,
        'title': project.title,
        'status': project.status,
        'semester': project.semester,
        'year': project.year,
        'survey': survey.priorities_list() if survey else None,
        'survey_allowed': ps_rec.allowed_list() if ps_rec else None,
        'myTeam': my_team
    })


@bp.get('/my/history')
@auth_required
def my_history():
    if g.user.role == 'teacher':
        return jsonify([])

    ps_list = ProjectStudent.query.filter_by(student_id=g.user.id).all()
    project_ids = [ps.project_id for ps in ps_list]

    projects = Project.query.filter(Project.id.in_(project_ids)).order_by(Project.year.desc(), Project.semester.desc()).all()

    result = []
    for p in projects:
        tm = TeamMember.query.join(Team).filter(
            Team.project_id == p.id, TeamMember.student_id == g.user.id
        ).first()

        my_team = None
        if tm:
            members = TeamMember.query.filter_by(team_id=tm.team_id).all()
            my_team = {
                'name': tm.team.name,
                'role': tm.role,
                'members': [{
                    'id': m.student.id, 'full_name': m.student.full_name,
                    'group_name': m.student.group_name, 'role': m.role,
                    'contact_phone': m.student.contact_phone,
                    'contact_email': m.student.contact_email,
                    'contact_social': m.student.contact_social
                } for m in members]
            }

        result.append({
            'id': p.id,
            'title': p.title,
            'status': p.status,
            'semester': p.semester,
            'year': p.year,
            'myTeam': my_team
        })

    return jsonify(result)


@bp.get('/notifications')
@auth_required
def get_notifications():
    notifications = Notification.query.filter_by(user_id=g.user.id).order_by(Notification.created_at.desc()).limit(50).all()
    unread_count = Notification.query.filter_by(user_id=g.user.id, is_read=False).count()
    return jsonify({
        'list': [n.to_dict() for n in notifications],
        'unread': unread_count
    })


@bp.post('/notifications/read')
@auth_required
def read_notifications():
    Notification.query.filter_by(user_id=g.user.id, is_read=False).update({'is_read': True})
    db.session.commit()
    return jsonify({'ok': True})


@bp.post('/create_empty')
@role_required('teacher')
def create_empty_project():
    d = request.get_json() or {}
    title = (d.get('title') or '').strip()
    semester = int(d.get('semester') or 1)
    year = int(d.get('year') or 2026)

    if not title:
        return jsonify({'error': 'Введите название'}), 400

    p = Project(title=title, teacher_id=g.user.id, status='waiting', semester=semester, year=year)
    db.session.add(p)
    db.session.flush()

    db.session.add(Notification(
        user_id=g.user.id,
        title='Проект создан',
        message=f'Вы успешно создали проект «{title}» ({semester}-й семестр, {year}).'
    ))
    db.session.commit()
    return jsonify({'id': p.id})


@bp.get('/dashboard')
@role_required('teacher')
def dashboard():
    projects = Project.query.filter_by(teacher_id=g.user.id).order_by(Project.id.desc()).all()
    result = []
    for p in projects:
        participants = ProjectStudent.query.filter_by(project_id=p.id).all()
        members = []
        for ps in participants:
            tm = TeamMember.query.join(Team).filter(
                Team.project_id == p.id,
                TeamMember.student_id == ps.student_id
            ).first()
            members.append({
                'id': ps.student.id,
                'full_name': ps.student.full_name,
                'group_name': ps.student.group_name,
                'rating': ps.student.rating if ps.student.rating is not None else 3,
                'role': tm.role if tm else 'В запасе',
                'contact_phone': ps.student.contact_phone,
                'contact_email': ps.student.contact_email,
                'contact_social': ps.student.contact_social
            })
        result.append({
            'id': p.id,
            'title': p.title,
            'semester': p.semester,
            'year': p.year,
            'status': p.status,
            'members': members
        })
    return jsonify(result)


@bp.post('/move_student')
@role_required('teacher')
def move_student():
    d = request.get_json() or {}
    student_id = d.get('student_id')
    from_pid = d.get('from_project_id')
    to_pid = d.get('to_project_id')
    force = bool(d.get('force'))

    if not all([student_id, from_pid, to_pid]):
        return jsonify({'error': 'Неверные данные'}), 400

    student_id = int(student_id)
    from_pid = int(from_pid)
    to_pid = int(to_pid)

    if from_pid == to_pid:
        return jsonify({'ok': True})

    from_project = Project.query.filter_by(id=from_pid, teacher_id=g.user.id).first()
    to_project = Project.query.filter_by(id=to_pid, teacher_id=g.user.id).first()
    if not from_project or not to_project:
        return jsonify({'error': 'Доступ запрещен'}), 403

    already_there = ProjectStudent.query.filter_by(project_id=to_pid, student_id=student_id).first()
    if already_there:
        return jsonify({'ok': True, 'info': 'Студент уже в этом проекте'})

    # Проверяем конфликты: студент уже в другом проекте с тем же semester/year
    conflicts = _find_conflicts([student_id], to_project.semester, to_project.year, exclude_pid=to_pid)
    # Исключаем проект, из которого переносим (он не конфликт, его мы как раз и покидаем)
    conflicts = [c for c in conflicts if c['project_id'] != from_pid]

    if conflicts and not force:
        return jsonify({
            'error': 'Студент уже состоит в другом проекте за этот семестр/год',
            'conflicts': conflicts
        }), 409

    if force:
        for c in conflicts:
            if not c['is_own']:
                return jsonify({
                    'error': 'Нельзя перенести студента из проекта другого преподавателя'
                }), 403
            old_pid = c['project_id']
            teams = Team.query.filter_by(project_id=old_pid).all()
            for t in teams:
                tm = TeamMember.query.filter_by(team_id=t.id, student_id=student_id).first()
                if tm: db.session.delete(tm)
            old_ps = ProjectStudent.query.filter_by(project_id=old_pid, student_id=student_id).first()
            if old_ps: db.session.delete(old_ps)

    old_ps = ProjectStudent.query.filter_by(project_id=from_pid, student_id=student_id).first()
    allowed_roles = None

    if old_ps:
        allowed_roles = old_ps.allowed_roles
        teams = Team.query.filter_by(project_id=from_pid).all()
        for t in teams:
            tm = TeamMember.query.filter_by(team_id=t.id, student_id=student_id).first()
            if tm: db.session.delete(tm)
        db.session.delete(old_ps)

    new_ps = ProjectStudent(project_id=to_pid, student_id=student_id, allowed_roles=allowed_roles)
    db.session.add(new_ps)
    db.session.commit()

    return jsonify({'ok': True})


@bp.post('/<int:pid>/add_students')
@role_required('teacher')
def add_students(pid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p: return jsonify({'error': 'Проект не найден'}), 404

    d = request.get_json() or {}
    ids = d.get('studentIds') or []
    force = bool(d.get('force'))

    existing = [ps.student_id for ps in ProjectStudent.query.filter_by(project_id=pid).all()]
    new_ids = [sid for sid in ids if sid not in existing]

    conflicts = _find_conflicts(new_ids, p.semester, p.year, exclude_pid=pid)

    if conflicts and not force:
        return jsonify({
            'error': 'Студенты уже состоят в других проектах за этот семестр/год',
            'conflicts': conflicts
        }), 409

    moved_ids = []
    blocked = []
    if force:
        for c in conflicts:
            if not c['is_own']:
                blocked.append(c)
                continue
            old_pid = c['project_id']
            teams = Team.query.filter_by(project_id=old_pid).all()
            for t in teams:
                tm = TeamMember.query.filter_by(team_id=t.id, student_id=c['student_id']).first()
                if tm: db.session.delete(tm)
            old_ps = ProjectStudent.query.filter_by(project_id=old_pid, student_id=c['student_id']).first()
            if old_ps: db.session.delete(old_ps)
            moved_ids.append(c['student_id'])

        blocked_ids = {c['student_id'] for c in blocked}
        new_ids = [sid for sid in new_ids if sid not in blocked_ids]

    for sid in new_ids:
        db.session.add(ProjectStudent(project_id=pid, student_id=sid))
    db.session.commit()

    return jsonify({
        'ok': True,
        'moved': moved_ids,
        'blocked': [{
            'student_id': c['student_id'],
            'student_name': c['student_name'],
            'project_title': c['project_title'],
            'semester': c['semester'],
            'year': c['year']
        } for c in blocked]
    })


@bp.delete('/<int:pid>/students/<int:sid>')
@role_required('teacher')
def remove_student(pid, sid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p: return jsonify({'error': 'Проект не найден'}), 404

    ps = ProjectStudent.query.filter_by(project_id=pid, student_id=sid).first()
    if ps: db.session.delete(ps)
    teams = Team.query.filter_by(project_id=pid).all()
    for t in teams:
        tm = TeamMember.query.filter_by(team_id=t.id, student_id=sid).first()
        if tm: db.session.delete(tm)
    db.session.commit()
    return jsonify({'ok': True})


@bp.post('')
@role_required('teacher')
def create_project():
    d = request.get_json() or {}
    title = (d.get('title') or '').strip()
    ids = d.get('studentIds') or []
    allowed = d.get('allowedRoles') or {}
    semester = d.get('semester') or 1
    year = d.get('year') or 2026

    if not title or not ids:
        return jsonify({'error': 'Некорректные данные'}), 400

    try:
        semester = int(semester)
        year = int(year)
    except (TypeError, ValueError):
        return jsonify({'error': 'Некорректный семестр или год'}), 400

    if semester not in (1, 2):
        return jsonify({'error': 'Семестр должен быть 1 или 2'}), 400
    if year < 2000 or year > 2100:
        return jsonify({'error': 'Некорректный год'}), 400

    conflicts = _find_conflicts(ids, semester, year, exclude_pid=None)
    if conflicts:
        return jsonify({
            'error': 'Студенты уже состоят в других проектах за этот семестр/год',
            'conflicts': conflicts
        }), 409

    p = Project(title=title, teacher_id=g.user.id, status='waiting', semester=semester, year=year)
    db.session.add(p)
    db.session.flush()

    for sid in ids:
        roles = allowed.get(str(sid)) or allowed.get(sid)
        db.session.add(ProjectStudent(
            project_id=p.id, student_id=sid,
            allowed_roles=json.dumps(roles, ensure_ascii=False) if roles else None
        ))
    db.session.commit()
    return jsonify({'id': p.id, 'semester': p.semester, 'year': p.year})


@bp.post('/<int:pid>/survey')
@role_required('student')
def submit_survey(pid):
    d = request.get_json() or {}
    pr = d.get('priorities') or []
    if not isinstance(pr, list) or not pr:
        return jsonify({'error': 'Пустая анкета'}), 400

    ps = ProjectStudent.query.filter_by(project_id=pid, student_id=g.user.id).first()
    if not ps:
        return jsonify({'error': 'Вас нет в рассылке'}), 403

    allowed = ps.allowed_list()
    if len(set(pr)) != len(pr):
        return jsonify({'error': 'Приоритеты не должны повторяться'}), 400
    if allowed and any(r not in allowed for r in pr):
        return jsonify({'error': 'Недопустимая роль'}), 400

    s = Survey.query.filter_by(project_id=pid, student_id=g.user.id).first()
    if s:
        s.priorities = json.dumps(pr, ensure_ascii=False)
        s.is_read = False
    else:
        db.session.add(Survey(
            project_id=pid, student_id=g.user.id,
            priorities=json.dumps(pr, ensure_ascii=False),
            is_read=False
        ))

    project = Project.query.get(pid)
    db.session.add(Notification(
        user_id=project.teacher_id,
        title='Новая анкета',
        message=f'Студент {g.user.full_name} заполнил анкету в проекте «{project.title}».'
    ))
    db.session.commit()
    return jsonify({'ok': True})


@bp.post('/<int:pid>/distribute')
@role_required('teacher')
def run_distribution(pid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p:
        return jsonify({'error': 'Проект не найден'}), 404

    existing = Team.query.filter_by(project_id=pid).count()
    force = request.args.get('force') == '1'
    if existing > 0 and not force:
        return jsonify({'error': 'Команда уже сформирована', 'needConfirm': True}), 409

    parts = ProjectStudent.query.filter_by(project_id=pid).all()
    students = [{
        'id': x.student.id, 'full_name': x.student.full_name,
        'group_name': x.student.group_name, 'rating': x.student.rating or 3
    } for x in parts]
    surveys = {s.student_id: s.priorities_list() for s in Survey.query.filter_by(project_id=pid).all()}
    allowed = {x.student_id: x.allowed_list() for x in parts}

    teams, unassigned = distribute(students, surveys, allowed, team_size=3)

    team_obj = Team.query.filter_by(project_id=pid).first()
    if not team_obj:
        team_obj = Team(project_id=pid, name='Основная команда')
        db.session.add(team_obj)
        db.session.flush()
    else:
        TeamMember.query.filter_by(team_id=team_obj.id).delete()
        db.session.flush()

    if teams and teams[0]:
        for m in teams[0]:
            db.session.add(TeamMember(team_id=team_obj.id, student_id=m['id'], role=m['role']))
            db.session.add(Notification(
                user_id=m['id'],
                title='Вы в команде!',
                message=f'Преподаватель сформировал команду в проекте «{p.title}». Ваша роль: {m["role"]}.'
            ))

    p.status = 'moderation'
    db.session.commit()
    return jsonify({'ok': True})


@bp.get('/<int:pid>/state')
@role_required('teacher')
def state(pid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p:
        return jsonify({'error': 'Проект не найден'}), 404

    Survey.query.filter_by(project_id=pid, is_read=False).update({'is_read': True})
    db.session.commit()

    teams = []
    for t in Team.query.filter_by(project_id=pid).order_by(Team.id).all():
        members = [{
            'id': m.student.id, 'full_name': m.student.full_name,
            'group_name': m.student.group_name, 
            'rating': m.student.rating if m.student.rating is not None else 3,
            'role': m.role,
            'contact_phone': m.student.contact_phone,
            'contact_email': m.student.contact_email,
            'contact_social': m.student.contact_social
        } for m in TeamMember.query.filter_by(team_id=t.id).order_by(TeamMember.id).all()]
        teams.append({'id': t.id, 'name': t.name, 'members': members})

    all_participants = [{
        'id': x.student.id, 'full_name': x.student.full_name,
        'group_name': x.student.group_name, 'rating': x.student.rating or 3,
        'hasSurvey': Survey.query.filter_by(project_id=pid, student_id=x.student.id).first() is not None,
        'contact_phone': x.student.contact_phone,
        'contact_email': x.student.contact_email,
        'contact_social': x.student.contact_social
    } for x in ProjectStudent.query.filter_by(project_id=pid).all()]

    assigned_ids = {m.student_id for m in TeamMember.query.join(Team).filter(Team.project_id == pid).all()}
    unassigned = [x for x in all_participants if x['id'] not in assigned_ids]

    return jsonify({
        'project': p.to_dict(),
        'teams': teams,
        'unassigned': unassigned,
        'allParticipants': all_participants,
        'surveysCount': Survey.query.filter_by(project_id=pid).count(),
        'studentsCount': ProjectStudent.query.filter_by(project_id=pid).count()
    })


@bp.post('/<int:pid>/approve')
@role_required('teacher')
def approve(pid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p: return jsonify({'error': 'Проект не найден'}), 404

    p.status = 'approved'

    teams = Team.query.filter_by(project_id=pid).all()
    for t in teams:
        members = TeamMember.query.filter_by(team_id=t.id).all()
        for m in members:
            db.session.add(Notification(
                user_id=m.student_id,
                title='Команды утверждены',
                message=f'Ваша команда в проекте «{p.title}» официально утверждена. Можно приступать к работе!'
            ))

    db.session.commit()
    return jsonify({'ok': True})


@bp.get('/<int:pid>/export')
@role_required('teacher')
def export_project(pid):
    import csv, io
    from flask import Response

    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p: return jsonify({'error': 'Проект не найден'}), 404

    fmt = request.args.get('format', 'json').lower()
    data = []
    for t in Team.query.filter_by(project_id=pid).order_by(Team.id).all():
        for m in TeamMember.query.filter_by(team_id=t.id).order_by(TeamMember.id).all():
            data.append({
                'team': t.name, 'full_name': m.student.full_name,
                'group': m.student.group_name, 'role': m.role,
                'phone': m.student.contact_phone or '',
                'email': m.student.contact_email or '',
                'social': m.student.contact_social or ''
            })

    if fmt == 'csv':
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=['team', 'full_name', 'group', 'role', 'phone', 'email', 'social'])
        w.writeheader(); w.writerows(data)
        return Response(
            '\ufeff' + buf.getvalue(),
            mimetype='text/csv; charset=utf-8',
            headers={'Content-Disposition': f'attachment; filename=project_{pid}.csv'}
        )
    return jsonify(data)


@bp.post('/<int:pid>/archive_and_continue')
@role_required('teacher')
def archive_and_continue(pid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p:
        return jsonify({'error': 'Проект не найден'}), 404

    d = request.get_json() or {}
    new_semester = d.get('semester')
    new_year = d.get('year')

    if not new_semester or not new_year:
        return jsonify({'error': 'Укажите новый семестр и год'}), 400

    teams_snapshot = []
    current_teams = Team.query.filter_by(project_id=pid).all()
    for t in current_teams:
        members = []
        for m in TeamMember.query.filter_by(team_id=t.id).all():
            members.append({
                'full_name': m.student.full_name,
                'group_name': m.student.group_name,
                'role': m.role,
                'contact_phone': m.student.contact_phone,
                'contact_email': m.student.contact_email,
                'contact_social': m.student.contact_social
            })
        teams_snapshot.append({
            'name': t.name,
            'members': members
        })

    history_entry = ProjectHistory(
        project_id=p.id,
        semester=p.semester,
        year=p.year,
        snapshot_data=json.dumps(teams_snapshot, ensure_ascii=False)
    )
    db.session.add(history_entry)

    for t in current_teams:
        TeamMember.query.filter_by(team_id=t.id).delete()
    Team.query.filter_by(project_id=pid).delete()

    p.semester = int(new_semester)
    p.year = int(new_year)
    p.status = 'waiting'

    db.session.commit()

    return jsonify({'ok': True, 'message': 'Проект успешно перенесен в новый семестр'})


@bp.get('/<int:pid>/history')
@role_required('teacher')
def get_project_history(pid):
    p = Project.query.filter_by(id=pid, teacher_id=g.user.id).first()
    if not p:
        return jsonify({'error': 'Проект не найден'}), 404

    history = ProjectHistory.query.filter_by(project_id=pid).order_by(ProjectHistory.created_at.desc()).all()
    return jsonify([h.to_dict() for h in history])