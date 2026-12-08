from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import json
import secrets

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    uid = db.Column(db.String(30), unique=True, nullable=False)
    login = db.Column(db.String(64), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(16), nullable=False)
    full_name = db.Column(db.String(255), nullable=False)
    group_name = db.Column(db.String(64))
    rating = db.Column(db.Integer, default=3)
    is_admin = db.Column(db.Boolean, default=False, nullable=False)

    # Контакты для связи
    contact_phone = db.Column(db.String(30))
    contact_email = db.Column(db.String(120))
    contact_social = db.Column(db.String(255))  # Ссылка на ВК, Telegram и т.д.

    def to_dict(self):
        return {
            'id': self.id,
            'uid': self.uid,
            'login': self.login,
            'role': self.role,
            'full_name': self.full_name,
            'group_name': self.group_name,
            'rating': self.rating,
            'is_admin': self.is_admin,
            'contact_phone': self.contact_phone,
            'contact_email': self.contact_email,
            'contact_social': self.contact_social,
        }

    @staticmethod
    def generate_uid():
        """30-символьный уникальный идентификатор."""
        while True:
            candidate = secrets.token_hex(15)  # ровно 30 символов
            if not User.query.filter_by(uid=candidate).first():
                return candidate


class Project(db.Model):
    __tablename__ = 'projects'
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False)
    teacher_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    semester = db.Column(db.Integer, nullable=False, default=1)
    year = db.Column(db.Integer, nullable=False, default=2026)
    status = db.Column(db.String(16), default='waiting')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    participants = db.relationship('ProjectStudent', backref='project', cascade='all, delete-orphan')
    teams = db.relationship('Team', backref='project', cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'teacher_id': self.teacher_id,
            'semester': self.semester,
            'year': self.year,
            'status': self.status,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class ProjectHistory(db.Model):
    __tablename__ = 'project_history'
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id'), nullable=False)
    semester = db.Column(db.Integer, nullable=False)
    year = db.Column(db.Integer, nullable=False)
    # Снимок данных (команды, участники, роли) в формате JSON
    snapshot_data = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    project = db.relationship('Project', backref='history')

    def to_dict(self):
        return {
            'id': self.id,
            'semester': self.semester,
            'year': self.year,
            'created_at': self.created_at.strftime('%d.%m.%Y %H:%M'),
            'teams': json.loads(self.snapshot_data) if self.snapshot_data else []
        }


class ProjectStudent(db.Model):
    __tablename__ = 'project_students'
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    allowed_roles = db.Column(db.Text)

    student = db.relationship('User')
    __table_args__ = (db.UniqueConstraint('project_id', 'student_id'),)

    def allowed_list(self):
        return json.loads(self.allowed_roles) if self.allowed_roles else None


class Survey(db.Model):
    __tablename__ = 'surveys'
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    priorities = db.Column(db.Text, nullable=False)
    submitted_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_read = db.Column(db.Boolean, default=False, nullable=False)

    __table_args__ = (db.UniqueConstraint('project_id', 'student_id'),)

    def priorities_list(self):
        return json.loads(self.priorities)


class Team(db.Model):
    __tablename__ = 'teams'
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id'), nullable=False)
    name = db.Column(db.String(64), nullable=False)

    members = db.relationship('TeamMember', backref='team', cascade='all, delete-orphan')


class TeamMember(db.Model):
    __tablename__ = 'team_members'
    id = db.Column(db.Integer, primary_key=True)
    team_id = db.Column(db.Integer, db.ForeignKey('teams.id'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    role = db.Column(db.String(64), nullable=False)

    student = db.relationship('User')
    __table_args__ = (db.UniqueConstraint('team_id', 'student_id'),)


class Notification(db.Model):
    __tablename__ = 'notifications'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    message = db.Column(db.Text, nullable=False)
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    user = db.relationship('User', backref='notifications')

    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'message': self.message,
            'is_read': self.is_read,
            'created_at': self.created_at.strftime('%d.%m.%Y %H:%M')
        }