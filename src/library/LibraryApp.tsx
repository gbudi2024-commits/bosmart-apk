import React, { useState } from 'react';
import { LibraryAuthRole, LibrarySchool, LibraryUserSession } from './types';
import { activateLibrarySchoolContext } from './services/libraryPortalApi';
import { LibraryLoginScreen } from './components/LibraryLoginScreen';
import { LibrarySuperuserDashboard } from './components/LibrarySuperuserDashboard';
import { LibrarySchoolDashboard } from './components/LibrarySchoolDashboard';

interface LibraryViewState {
  role: LibraryAuthRole;
  session: LibraryUserSession;
  school?: LibrarySchool;
  enteredFromSuperuser?: boolean;
  superuserName?: string;
  superuserUsername?: string;
}

export const LibraryApp: React.FC = () => {
  const [view, setView] = useState<LibraryViewState | null>(null);

  const handleLoginSuccess = (
    role: LibraryAuthRole,
    session: LibraryUserSession,
    school?: LibrarySchool
  ) => {
    setView({
      role,
      session,
      school,
      enteredFromSuperuser: false,
      superuserName: role === 'superadmin' ? session.nama : undefined,
      superuserUsername: role === 'superadmin' ? session.username : undefined,
    });
  };

  const handleEnterSchoolFromSuperuser = (school: LibrarySchool) => {
    const isDemo = !school.gasApiUrl || !school.gasApiUrl.startsWith('http');
    activateLibrarySchoolContext(school, isDemo);
    setView((prev) => ({
      role: 'school',
      session: {
        success: true,
        username: prev?.superuserUsername || prev?.session.username || 'superuser',
        nama: prev?.superuserName || 'Superuser',
        role: isDemo ? 'Superuser (Simulasi)' : 'Superuser Inspection',
        isDemo,
        isSuperuserBypass: true,
      },
      school,
      enteredFromSuperuser: true,
      superuserName: prev?.superuserName || 'Superuser',
      superuserUsername: prev?.superuserUsername || prev?.session.username || 'superuser',
    }));
  };

  const handleBackToSuperuser = () => {
    setView((prev) => ({
      role: 'superadmin',
      session: {
        success: true,
        username: prev?.superuserUsername || 'superuser',
        nama: prev?.superuserName || 'Superuser',
        role: 'Superuser Cendekia Library',
      },
      superuserName: prev?.superuserName || 'Superuser',
      superuserUsername: prev?.superuserUsername || 'superuser',
    }));
  };

  const handleLogout = () => {
    setView(null);
  };

  if (!view) {
    return <LibraryLoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  if (view.role === 'superadmin') {
    return (
      <LibrarySuperuserDashboard
        adminName={view.session.nama}
        onEnterSchool={handleEnterSchoolFromSuperuser}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <LibrarySchoolDashboard
      session={view.session}
      school={view.school}
      onBackToSuperuser={view.enteredFromSuperuser ? handleBackToSuperuser : undefined}
      onLogout={handleLogout}
    />
  );
};

export default LibraryApp;
