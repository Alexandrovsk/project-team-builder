const App = {
  async init(){
    try{
      State.user = await API.get('/api/auth/me');
      await this.routeToUser();
    }catch{
      Router.show('screen-auth');
      Auth.showLogin();
    }
  },

  async routeToUser(){
    if(State.user.role === 'student'){
      document.getElementById('student-name').textContent = State.user.full_name;
      await Student.load();
      Router.show('screen-student');
      Student.go('profile');
    } else {
      document.getElementById('teacher-name').textContent = State.user.full_name;
      await Teacher.load();
      Router.show('screen-teacher');
      Teacher.go('mailing');
    }
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());