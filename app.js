/* app.js
   Implements:
     - Observer Pattern: Course (Subject) -> Student (Observer)
     - Strategy Pattern: GradingStrategy + implementations
     - Command Pattern: EnrollCommand, DropCommand, SubmitAssignmentCommand + undo
   All in-memory. UI hooks at bottom.
*/

// ---------- Models / Observer ----------
class Notification {
  constructor(title, message) {
    this.title = title;
    this.message = message;
    this.timestamp = Date.now();
  }
}

class Student {
  constructor(id, name) {
    this.id = id;
    this.name = name;
    this.inbox = [];
  }
  update(notification) {
    this.inbox.push(notification);
    log(`Student "${this.name}" received: ${notification.title}`);
  }
  clearInbox() { this.inbox = []; }
}

class Assignment {
  constructor(id, title, due) {
    this.id = id; this.title = title; this.due = due;
  }
}

// Subject (Course)
class Course {
  constructor(id, title) {
    this.id = id;
    this.title = title;
    this.assignments = [];
    this.observers = new Set(); // students subscribed
  }

  attach(student) { this.observers.add(student); log(`Attached ${student.name} to ${this.title}`); }
  detach(student) { this.observers.delete(student); log(`Detached ${student.name} from ${this.title}`); }
  notifyAll(notification) {
    this.observers.forEach(o => o.update(notification));
  }

  publishAssignment(title, due) {
    const a = new Assignment(`${this.id}-a${this.assignments.length+1}`, title, due);
    this.assignments.push(a);
    const n = new Notification(`New Assignment in ${this.title}: ${title}`, `Due: ${due}`);
    this.notifyAll(n);
    log(`Published assignment "${title}" in course "${this.title}"`);
  }
}

// ---------- Strategy: Grading ----------
class Grade {
  constructor(label, value) { this.label = label; this.value = value; }
}

class GradingStrategy {
  calculate(scores) { throw new Error('calculate() not implemented'); }
}

class PercentageGrading extends GradingStrategy {
  calculate(scores) {
    if(scores.length === 0) return new Grade('Percentage', 0);
    const avg = scores.reduce((s,x)=>s+x,0)/scores.length;
    return new Grade('Percentage', Math.round(avg*100)/100);
  }
}

class CGPAGrading extends GradingStrategy {
  calculate(scores) {
    if(scores.length === 0) return new Grade('CGPA', 0);
    const avg = scores.reduce((s,x)=>s+x,0)/scores.length;
    const cgpa = (avg/100)*10;
    return new Grade('CGPA', Math.round(cgpa*100)/100);
  }
}

class PassFailGrading extends GradingStrategy {
  constructor(threshold = 40) { super(); this.threshold = threshold; }
  calculate(scores) {
    if(scores.length === 0) return new Grade('PASS/FAIL', 'NO_SCORES');
    const avg = scores.reduce((s,x)=>s+x,0)/scores.length;
    return new Grade(avg >= this.threshold ? 'PASS' : 'FAIL', Math.round(avg*100)/100);
  }
}

// GradeService holds current strategy
class GradeService {
  constructor() { this.strategy = new PercentageGrading(); }
  setStrategy(s) { this.strategy = s; log(`Grading strategy set to ${s.constructor.name}`); }
  grade(scores) { return this.strategy.calculate(scores); }
}

// ---------- Command Pattern ----------
class Command {
  execute() { throw new Error('execute not implemented'); }
  undo() { throw new Error('undo not implemented'); }
}

// Receiver: EnrollmentService
class EnrollmentService {
  enroll(student, course) {
    course.attach(student);
    return true;
  }
  drop(student, course) {
    course.detach(student);
    return true;
  }
}

class EnrollCommand extends Command {
  constructor(student, course, receiver) {
    super();
    this.student = student; this.course = course; this.receiver = receiver;
    this.executed = false;
  }
  execute() { this.receiver.enroll(this.student, this.course); this.executed = true; }
  undo() { if(this.executed) this.receiver.drop(this.student, this.course); }
}

class DropCommand extends Command {
  constructor(student, course, receiver) {
    super();
    this.student = student; this.course = course; this.receiver = receiver;
    this.executed = false;
  }
  execute() { this.receiver.drop(this.student, this.course); this.executed = true; }
  undo() { if(this.executed) this.receiver.enroll(this.student, this.course); }
}

// SubmitAssignmentCommand (demonstrates encapsulating a request)
class SubmitAssignmentCommand extends Command {
  constructor(student, course, assignment) {
    super();
    this.student = student; this.course = course; this.assignment = assignment;
    this.submitted = false;
  }
  execute() {
    // example: attach a "submission" notification to the course (or store in student)
    const n = new Notification(`Submission: ${this.assignment.title}`, `${this.student.name} submitted assignment`);
    this.course.notifyAll(n); // simplistic broadcast to observe effect
    this.submitted = true;
  }
  undo() {
    if(this.submitted) {
      const n = new Notification(`Undo Submission: ${this.assignment.title}`, `${this.student.name} undone submission`);
      this.course.notifyAll(n);
      this.submitted = false;
    }
  }
}

// ---------- Demo data + controller logic ----------
const students = [
  new Student('s1','Alice'),
  new Student('s2','Bob'),
  new Student('s3','Charlie'),
];

const courses = [
  new Course('c1','Intro to Design Patterns'),
  new Course('c2','Web Development Basics'),
];

const enrollmentService = new EnrollmentService();
const gradeService = new GradeService();
const commandHistory = []; // stack for undo

// Utility: logging to UI & console
function log(msg) {
  const el = document.getElementById('log');
  const time = new Date().toLocaleTimeString();
  if(el) { el.innerHTML = `${time} — ${escapeHtml(msg)}<br/>` + el.innerHTML; }
  console.debug(`[LMS] ${time} - ${msg}`);
}
function escapeHtml(s){ return String(s).replaceAll('<','&lt;').replaceAll('>','&gt;'); }

// ---------- UI wiring ----------
function populateSelects() {
  const courseSelect = document.getElementById('courseSelect');
  const studentSelect = document.getElementById('studentSelect');
  courseSelect.innerHTML = '';
  studentSelect.innerHTML = '';
  courses.forEach(c => {
    const opt = document.createElement('option'); opt.value = c.id; opt.textContent = c.title;
    courseSelect.appendChild(opt);
  });
  students.forEach(s => {
    const opt = document.createElement('option'); opt.value = s.id; opt.textContent = s.name;
    studentSelect.appendChild(opt);
  });
  refreshEnrollmentsView();
}

function findCourseById(id) { return courses.find(c => c.id === id); }
function findStudentById(id) { return students.find(s => s.id === id); }

function refreshEnrollmentsView() {
  const el = document.getElementById('enrollments');
  let html = '<b>Enrollments:</b><br/>';
  courses.forEach(c => {
    const names = Array.from(c.observers).map(s => s.name).join(', ') || '(none)';
    html += `<div><b>${escapeHtml(c.title)}:</b> ${escapeHtml(names)}</div>`;
  });
  el.innerHTML = html;
}

function viewInbox(studentId) {
  const s = findStudentById(studentId);
  const box = document.getElementById('inbox');
  if(!s) return;
  if(s.inbox.length === 0) box.innerHTML = '<i>Inbox empty</i>';
  else {
    box.innerHTML = s.inbox.slice().reverse().map(n => `<div><b>${escapeHtml(n.title)}</b> — ${escapeHtml(n.message)} <small>(${new Date(n.timestamp).toLocaleTimeString()})</small></div>`).join('');
  }
}

// Attach UI event listeners
document.addEventListener('DOMContentLoaded', () => {
  populateSelects();

  document.getElementById('publishBtn').addEventListener('click', () => {
    const courseId = document.getElementById('courseSelect').value;
    const title = document.getElementById('assignmentTitle').value.trim() || 'Quick Assignment';
    const due = document.getElementById('assignmentDue').value.trim() || new Date(Date.now()+7*24*3600*1000).toISOString().slice(0,10);
    const course = findCourseById(courseId);
    course.publishAssignment(title, due);
    refreshEnrollmentsView();
  });

  document.getElementById('viewInboxBtn').addEventListener('click', () => {
    const studentId = document.getElementById('studentSelect').value;
    viewInbox(studentId);
  });

  document.getElementById('clearInboxBtn').addEventListener('click', () => {
    const studentId = document.getElementById('studentSelect').value;
    const s = findStudentById(studentId);
    s.clearInbox();
    viewInbox(studentId);
    log(`Cleared inbox of ${s.name}`);
  });

  document.getElementById('enrollBtn').addEventListener('click', () => {
    const studentId = document.getElementById('studentSelect').value;
    const courseId = document.getElementById('courseSelect').value;
    const s = findStudentById(studentId); const c = findCourseById(courseId);
    const cmd = new EnrollCommand(s, c, enrollmentService);
    cmd.execute();
    commandHistory.push(cmd);
    refreshEnrollmentsView();
    log(`${s.name} enrolled into ${c.title} (command pushed)`);
  });

  document.getElementById('dropBtn').addEventListener('click', () => {
    const studentId = document.getElementById('studentSelect').value;
    const courseId = document.getElementById('courseSelect').value;
    const s = findStudentById(studentId); const c = findCourseById(courseId);
    const cmd = new DropCommand(s, c, enrollmentService);
    cmd.execute();
    commandHistory.push(cmd);
    refreshEnrollmentsView();
    log(`${s.name} dropped from ${c.title} (command pushed)`);
  });

  document.getElementById('undoBtn').addEventListener('click', () => {
    const cmd = commandHistory.pop();
    if(!cmd) { alert('No command to undo'); return; }
    cmd.undo();
    refreshEnrollmentsView();
    log(`Undid command ${cmd.constructor.name}`);
  });

  // Grading strategy UI
  document.getElementById('setStrategyBtn').addEventListener('click', () => {
    const type = document.getElementById('gradingSelect').value;
    const threshold = parseFloat(document.getElementById('threshold').value) || 40;
    switch(type) {
      case 'percentage': gradeService.setStrategy(new PercentageGrading()); break;
      case 'cgpa': gradeService.setStrategy(new CGPAGrading()); break;
      case 'passfail': gradeService.setStrategy(new PassFailGrading(threshold)); break;
    }
    alert(`Strategy set to ${type}`);
  });

  document.getElementById('computeBtn').addEventListener('click', () => {
    const raw = document.getElementById('scores').value;
    if(!raw.trim()) { alert('Enter some scores'); return; }
    const arr = raw.split(',').map(s => parseFloat(s.trim())).filter(n => !isNaN(n));
    const g = gradeService.grade(arr);
    const out = (typeof g.value === 'number') ? `${g.value}` : `${g.value}`;
    document.getElementById('gradeResult').textContent = `${g.label} → ${out}`;
    log(`Computed grade: ${g.label} -> ${out}`);
  });

  // Quick demo: subscribe Alice to both courses initially
  courses[0].attach(students[0]);
  courses[1].attach(students[0]);
  refreshEnrollmentsView();
  log('Demo initialized: Alice auto-subscribed to both courses.');
});

