import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import Layout from './components/Layout.jsx';
import { Load } from './components/ui.jsx';
import { useMe } from './lib/session.jsx';
import Assignments from './pages/Assignments.jsx';
import Attendance from './pages/Attendance.jsx';
import Login from './pages/Login.jsx';
import Messages from './pages/Messages.jsx';
import AiHelper from './pages/AiHelper.jsx';
import Images from './pages/Images.jsx';
import Marks from './pages/Marks.jsx';
import MyWeek from './pages/MyWeek.jsx';
import MyWork from './pages/MyWork.jsx';
import Notices from './pages/Notices.jsx';
import ReportCard from './pages/ReportCard.jsx';
import Reports from './pages/Reports.jsx';
import Student from './pages/Student.jsx';
import Students from './pages/Students.jsx';
import Teachers from './pages/Teachers.jsx';
import TeacherToday from './pages/TeacherToday.jsx';
import Timetable from './pages/Timetable.jsx';
import Today from './pages/Today.jsx';

// Each role gets its own pages. The server checks every request again, this only decides what to show.
const notices = { path: 'notices', element: <Notices /> };
const chat = { path: 'messages', element: <Messages /> };
const staff = [chat, { path: 'attendance/:classId?', element: <Attendance /> }, { path: 'reports/:classId?/:studentId?', element: <Reports /> }, { path: 'students', element: <Students /> }, { path: 'students/:id', element: <Student /> }, notices];
const PAGES = {
  admin: [{ index: true, element: <Today /> }, { path: 'teachers', element: <Teachers /> }, { path: 'timetable', element: <Timetable /> }, { path: 'images', element: <Images /> }, ...staff],
  teacher: [{ index: true, element: <TeacherToday /> }, { path: 'assignments', element: <Assignments /> }, { path: 'assignments/:id', element: <Marks /> }, ...staff],
  student: [{ index: true, element: <MyWeek /> }, { path: 'assignments', element: <MyWork /> }, { path: 'report', element: <ReportCard /> }, chat, { path: 'ai', element: <AiHelper /> }, notices],
};
const router = Object.fromEntries(Object.entries(PAGES).map(([role, children]) => [role, () => createBrowserRouter([{ element: <Layout />, children: [...children, { path: '*', element: <Navigate to="/" replace /> }] }])]));
const made = {};

export default function App() {
  const me = useMe();
  return <Load query={me}>{(user) => (user ? <RouterProvider key={user.id} router={(made[user.role] ??= router[user.role]())} /> : <Login />)}</Load>;
}
