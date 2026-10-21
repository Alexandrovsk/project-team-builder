from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import json

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    login = db.Column(db.String(64), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(16), nullable=False)
    full_name = db.Column(db.String(255), nullable=False)
    group_name = db.Column(db.String(64))
    rating = db.Column(db.Integer, default=3)
    is_admin = db.Column(db.Boolean, default=False, nullable=False)

    def to_dict(self):
        return {
            'id': self.id, 'login': self.login, 'role': self.role,
            'full_name': self.full_name, 'group_name': self.group_name,
            'rating': self.rating,
            'is_admin': self.is_admin,
        }


class Project(db.Model):
    __tablename__ = 'projects'
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False)
    teacher_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    status = db.Column(db.String(16), default='waiting')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    participants = db.relationship('ProjectStudent', backref='project', cascade='all, delete-orphan')
    teams = db.relationship('Team', backref='project', cascade='all, delete-orphan')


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