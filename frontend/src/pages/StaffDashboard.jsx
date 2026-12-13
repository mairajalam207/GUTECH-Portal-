import { useSession } from '../auth/SessionProvider.jsx';

export default function StaffDashboard() {
  const { user } = useSession();
  return <section><h1>Staff portal</h1><p>Welcome, {user.displayName}.</p><p>The dashboard and registration review will be available after the feature branch is merged.</p></section>;
}
