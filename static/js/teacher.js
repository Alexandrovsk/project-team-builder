/* логика интерфейса преподавателя */
const Teacher = { 
  async load(){
    State.groups = await API.get('/api/groups');
    State.students = await API.get('/api/students');
  },

  async go(page){
    document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));

    if(page === 'mailing'){
      State.selectedGroups = [];
      State.selectedStudents = [];
      State.allowedRoles = {};
      document.getElementById('project-title').value = '';
      this.renderGroups();
      this.renderStudents();
    }
    if(page === 'roles'){ this.renderRolesTree(); }
    if(page === 'waiting'){ this.refreshProgress(); }
    if(page === 'approve'){ await this.loadProjectState(); this.renderApprove(); }
    if(page === 'editor'){ this.renderEditor(); }
    if(page === 'projects'){ await this.showProjectsList(); return; }

    Router.page('#teacher-content', page);
  },

  /* отправка анкет (создание проекта) */
  renderGroups(){
    const box = document.getElementById('groups-list');
    box.innerHTML = '';
    State.groups.forEach(g => {
      const div = document.createElement('div');
      div.className = 'list-item' + (State.selectedGroups.includes(g) ? ' selected' : '');
      div.innerHTML = `<span>${g}</span>
                       <input type="checkbox" ${State.selectedGroups.includes(g)?'checked':''}>`;
      div.onclick = e => { if(e.target.tagName === 'INPUT') return; Teacher.toggleGroup(g); };
      div.querySelector('input').onchange = () => Teacher.toggleGroup(g);
      box.appendChild(div);
    });
  },

  toggleGroup(g){
    if(State.selectedGroups.includes(g))
      State.selectedGroups = State.selectedGroups.filter(x => x !== g);
    else State.selectedGroups.push(g);

    State.selectedStudents = State.students
      .filter(s => State.selectedGroups.includes(s.group_name))
      .map(s => s.id);

    this.renderGroups();
    this.renderStudents();
  },

  renderStudents(){
    const box = document.getElementById('students-list');
    box.innerHTML = '';
    const list = State.students.filter(s => State.selectedGroups.includes(s.group_name));
    if(!list.length){
      box.innerHTML = '<p style="padding:10px;color:#888">Выберите группы слева</p>';
      return;
    }
    list.forEach(s => {
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML = `<span>${s.full_name}</span>
        <input type="checkbox" ${State.selectedStudents.includes(s.id)?'checked':''}>`;
      div.querySelector('input').onchange = e => {
        if(e.target.checked){
          if(!State.selectedStudents.includes(s.id)) State.selectedStudents.push(s.id);
        } else {
          State.selectedStudents = State.selectedStudents.filter(id => id !== s.id);
        }
      };
      box.appendChild(div);
    });
  },

  async createProject(){
    const title = document.getElementById('project-title').value.trim();
    if(!title){ alert('Введите название проекта'); return; }
    if(!State.selectedStudents.length){ alert('Выберите хотя бы одного студента'); return; }

    try{
      const res = await API.post('/api/projects', {
        title: title,
        studentIds: State.selectedStudents,
        allowedRoles: State.allowedRoles
      });
      State.currentProjectId = res.id;
      this.go('roles');
    }catch(e){ alert(e.message); }
  },

  /* ограничение ролей */
  renderRolesTree(){
    const box = document.getElementById('roles-tree');
    box.innerHTML = '';
    State.selectedGroups.forEach(g => {
      const groupStudents = State.students.filter(s =>
        s.group_name === g && State.selectedStudents.includes(s.id));
      if(!groupStudents.length) return;

      const wrap = document.createElement('div');
      wrap.className = 'tree-group';
      wrap.innerHTML = `<strong>${g}</strong>`;

      groupStudents.forEach(s => {
        const div = document.createElement('div');
        div.className = 'tree-student';
        div.textContent = s.full_name;
        div.onclick = () => {
          box.querySelectorAll('.tree-student').forEach(x => x.classList.remove('active'));
          div.classList.add('active');
          Teacher.showRoleCheckboxes(s);
        };
        wrap.appendChild(div);
      });
      box.appendChild(wrap);
    });
  },

  showRoleCheckboxes(student){
    document.getElementById('roles-student-name').textContent = student.full_name;
    const box = document.getElementById('roles-checkboxes');
    box.innerHTML = '';
    const allowed = State.allowedRoles[student.id] || State.roles;

    State.roles.forEach(role => {
      const label = document.createElement('label');
      label.style.cssText = 'display:block;margin-bottom:8px;';
      label.innerHTML = `<input type="checkbox" ${allowed.includes(role)?'checked':''}> ${role}`;
      label.querySelector('input').onchange = e => {
        if(!State.allowedRoles[student.id]) State.allowedRoles[student.id] = [...State.roles];
        if(e.target.checked){
          if(!State.allowedRoles[student.id].includes(role))
            State.allowedRoles[student.id].push(role);
        } else {
          State.allowedRoles[student.id] = State.allowedRoles[student.id].filter(r => r !== role);
        }
      };
      box.appendChild(label);
    });
  },

  async finalizeProject(){
    // Проект уже создан в createProject — просто переходим к ожиданию
    this.go('waiting');
  },

  /* ожидание анкет */
  async refreshProgress(){
    if(!State.currentProjectId){ this.go('mailing'); return; }
    try{
      const st = await API.get(`/api/projects/${State.currentProjectId}/state`);
      document.getElementById('surveys-progress').textContent =
        `${st.surveysCount}/${st.studentsCount}`;
    }catch(e){ /* игнорируем */ }
  },

  async runDistribution(){
    try{
      await API.post(`/api/projects/${State.currentProjectId}/distribute`, {});
      this.go('approve');
    }catch(e){ alert(e.message); }
  },

  /* утверждение команд */
  async loadProjectState(){
    State.teacherState = await API.get(`/api/projects/${State.currentProjectId}/state`);
  },

  renderApprove(){
    const st = State.teacherState;
    if(!st) return;

    const tbox = document.getElementById('teams-approve');
    tbox.innerHTML = '';
    st.teams.forEach((t, i) => {
      const div = document.createElement('div');
      div.className = 'team-row';
      div.innerHTML = `<span>${t.name}</span>
                       <span style="color:#888">${t.members.length} чел.</span>`;
      div.onclick = () => Teacher.openEditor(i);
      tbox.appendChild(div);
    });

    const ubox = document.getElementById('unassigned-list');
    ubox.innerHTML = '';
    if(!st.unassigned.length){
      ubox.innerHTML = '<p style="padding:10px;color:#888">Все распределены</p>';
    } else {
      st.unassigned.forEach(s => {
        const div = document.createElement('div');
        div.className = 'list-item';
        div.innerHTML = `<span>${s.full_name}</span>
                         <span style="color:var(--accent);font-size:12px">добавить ▸</span>`;
        div.onclick = () => Teacher.addUnassigned(s);
        ubox.appendChild(div);
      });
    }
  },

  async addUnassigned(student){
    if(!State.teacherState.teams.length) return;
    const team = State.teacherState.teams[0];
    try{
      await API.post(`/api/projects/${State.currentProjectId}/teams/${team.id}/members`, {
        studentId: student.id,
        role: 'Разработчик'
      });
      await this.loadProjectState();
      this.renderApprove();
    }catch(e){ alert(e.message); }
  },

  openEditor(i){
    State.currentTeamIndex = i;
    this.go('editor');
  },

  renderEditor(){
    const st = State.teacherState;
    const team = st.teams[State.currentTeamIndex];
    document.getElementById('editor-team-name').textContent = team.name;
    const tbody = document.getElementById('editor-team-body');
    tbody.innerHTML = '';
    team.members.forEach(m => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${m.full_name}</td><td>${m.group_name||'—'}</td><td>${m.role}</td>`;
      tbody.appendChild(tr);
    });
  },

  async approveProject(){
    try{
      await API.post(`/api/projects/${State.currentProjectId}/approve`, {});
      await this.loadProjectState();
      this.renderProjectView();
    }catch(e){ alert(e.message); }
  },

  /* экспорт */
  exportProject(format){
    if(!State.currentProjectId){ alert('Проект не выбран'); return; }
    window.open(`/api/projects/${State.currentProjectId}/export?format=${format}`, '_blank');
  },

  /* список проектов */
  async showProjectsList(){
    document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('show'));
    try{
      const projects = await API.get('/api/projects/my');
      Teacher.renderProjectsList(projects);
      Router.page('#teacher-content', 'projects');
    }catch(e){
      alert(e.message);
    }
  },

  renderProjectsList(projects){
    const box = document.getElementById('projects-list');
    box.innerHTML = '';

    if(!projects.length){
      box.innerHTML = '<p style="padding:10px;color:#888">У вас пока нет проектов</p>';
      return;
    }

    const statusLabels = {
      waiting:    'Ожидание анкет',
      moderation: 'На модерации',
      approved:   'Утверждён',
      finished:   'Завершён'
    };

    projects.forEach(p => {
      const div = document.createElement('div');
      div.className = 'team-row';
      div.innerHTML = `
        <span>
          <strong>${p.title}</strong>
          <span style="color:#888;margin-left:8px">#${p.id}</span>
        </span>
        <span style="color:var(--accent)">
          ${statusLabels[p.status] || p.status} ▸
        </span>`;
      div.onclick = () => Teacher.openProject(p.id);
      box.appendChild(div);
    });
  },

  /* просмотр проета */
  async openProject(pid){
    State.currentProjectId = pid;
    try{
      await Teacher.loadProjectState();
      Teacher.renderProjectView();
      Router.page('#teacher-content', 'project-view');
    }catch(e){
      alert(e.message);
    }
  },

  renderProjectView(){
    const st = State.teacherState;
    if(!st) return;

    document.getElementById('pv-title').textContent = st.project.title;

    const statusLabels = {
      waiting:    'Ожидание анкет',
      moderation: 'На модерации',
      approved:   'Утверждён',
      finished:   'Завершён'
    };
    document.getElementById('pv-status').textContent =
      statusLabels[st.project.status] || st.project.status;

    // Команды
    const teamsBox = document.getElementById('pv-teams');
    teamsBox.innerHTML = '';
    if(!st.teams.length){
      teamsBox.innerHTML = '<p style="color:#888">Команды ещё не сформированы</p>';
    } else {
      st.teams.forEach(t => {
        const div = document.createElement('div');
        div.className = 'team-row';
        div.innerHTML = `<span>${t.name}</span>
                         <span style="color:#888">${t.members.length} чел.</span>`;
        teamsBox.appendChild(div);
      });
    }

    // Нераспределённые
    const uBox = document.getElementById('pv-unassigned');
    uBox.innerHTML = '';
    if(!st.unassigned.length){
      uBox.innerHTML = '<p style="color:#888">Все распределены</p>';
    } else {
      st.unassigned.forEach(s => {
        const div = document.createElement('div');
        div.className = 'list-item';
        div.textContent = s.full_name;
        uBox.appendChild(div);
      });
    }

    // Кнопка утверждения
    const btn = document.getElementById('pv-approve-btn');
    if(st.project.status === 'approved' || st.project.status === 'finished'){
      btn.disabled = true;
      btn.textContent = 'Уже утверждён';
      btn.style.opacity = 0.6;
      btn.style.cursor = 'not-allowed';
    } else {
      btn.disabled = false;
      btn.textContent = 'Утвердить команды';
      btn.style.opacity = 1;
      btn.style.cursor = 'pointer';
    }
  }
};