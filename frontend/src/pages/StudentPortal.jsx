import { Link, Route, Routes } from 'react-router-dom';
import { useSession } from '../auth/SessionProvider.jsx';
import { listStudentRecords } from '../api/studentRecords.js';
import { useRecordList } from '../components/useRecordList.js';
import { useStudentProfile } from '../components/useStudentProfile.js';
import StudentProfilePage from './StudentProfilePage.jsx';

export default function StudentPortal() {
  const { user } = useSession();
  const canRead = user.capabilities.includes('student:records:read');
  const records = useRecordList(listStudentRecords, canRead);
  const profileState = useStudentProfile(canRead && user.audience === 'student');
  return (
    <Routes>
      <Route path="profile" element={<StudentProfilePage user={user} profileState={profileState} recordsResult={records} />} />
      <Route path="*" element={<section><h1>Student portal</h1><p>Welcome, {user.displayName}.</p><p>The dashboard and course registration will be available after the feature branch is merged.</p><Link to="/student/profile">View profile</Link></section>} />
    </Routes>
  );
}
