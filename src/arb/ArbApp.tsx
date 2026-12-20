import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArbAuthRole, ArbSchool, ArbUserSession } from './types';
import {
  activateArbSchoolContext,
  isArbSchoolLocked,
} from './services/arbPortalApi';
import { ArbLoginScreen } from './components/ArbLoginScreen';
import { ArbSuperAdminDashboard } from './components/ArbSuperAdminDashboard';
import { ArbSchoolDashboard } from './components/ArbSchoolDashboard';

interface ArbViewState {
  role: ArbAuthRole;
  session: ArbUserSession;
  school?: ArbSchool;
  enteredFromSuperAdmin?: boolean;
  superAdminName?: string;
}

const ARB_SESSION_KEY = 'arb_session_view';

function clearArbSessionStorage() {
  try {
    localStorage.removeItem(ARB_SESSION_KEY);
    sessionStorage.removeItem(ARB_SESSION_KEY);
    sessionStorage.removeItem('arb_last_activity');
    sessionStorage.removeItem('arb_logged_in_data');
  } catch {
    // ignore storage errors
  }
}

function loadInitialArbSession(): { view: ArbViewState | null; expiredMessage: string | null } {
  try {
    const raw = localStorage.getItem(ARB_SESSION_KEY) || sessionStorage.getItem(ARB_SESSION_KEY);
    if (!raw) return { view: null, expiredMessage: null };

    const parsed = JSON.parse(raw) as ArbViewState;
    if (!parsed || !parsed.role || !parsed.session) {
      clearArbSessionStorage();
      return { view: null, expiredMessage: null };
    }

    if (parsed.role === 'school' && !parsed.enteredFromSuperAdmin && parsed.school) {
      if (isArbSchoolLocked(parsed.school.id)) {
        clearArbSessionStorage();
        return {
          view: null,
          expiredMessage: 'Akses sekolah ini sedang dikunci oleh Superuser.',
        };
      }
      activateArbSchoolContext(parsed.school, Boolean(parsed.session.isDemo));
    } else if (parsed.role === 'school' && parsed.school) {
      activateArbSchoolContext(parsed.school, Boolean(parsed.session.isDemo));
    }

    return { view: parsed, expiredMessage: null };
  } catch {
    clearArbSessionStorage();
    return { view: null, expiredMessage: null };
  }
}

function persistArbSession(nextView: ArbViewState | null) {
  try {
    if (!nextView) {
      clearArbSessionStorage();
      return;
    }
    const safeSchool = nextView.school
      ? (() => {
          const copy = { ...nextView.school };
          delete copy.password;
          delete copy.passwordHash;
          return copy;
        })()
      : undefined;
    const safeView: ArbViewState = {
      ...nextView,
      school: safeSchool,
    };
    localStorage.setItem(ARB_SESSION_KEY, JSON.stringify(safeView));
  } catch {
    // ignore storage errors
  }
}

export const ArbApp: React.FC = () => {
  const initialRef = useRef<{ view: ArbViewState | null; expiredMessage: string | null } | null>(
    null
  );
  if (initialRef.current === null) {
    initialRef.current = loadInitialArbSession();
  }

  const [view, setView] = useState<ArbViewState | null>(initialRef.current.view);
  const [sessionNotice, setSessionNotice] = useState<string | null>(
    initialRef.current.expiredMessage
  );
  const lastTouchRef = useRef<number>(Date.now());

  const handleLogout = useCallback((reason?: string) => {
    clearArbSessionStorage();
    setView(null);
    if (reason) {
      setSessionNotice(reason);
    }
  }, []);

  useEffect(() => {
    persistArbSession(view);
  }, [view]);

  // Cek status gembok terbaru langsung dari data Superuser
  useEffect(() => {
    if (!view || view.role !== 'school' || view.enteredFromSuperAdmin || !view.school) return;
    const activeSchoolId = view.school.id;

    const checkSuperuserLock = () => {
      if (isArbSchoolLocked(activeSchoolId)) {
        handleLogout('Akses sekolah ini dikunci oleh Superuser.');
      }
    };

    checkSuperuserLock();
    window.addEventListener('focus', checkSuperuserLock);
    window.addEventListener('arb-schools-updated', checkSuperuserLock);
    window.addEventListener('storage', checkSuperuserLock);
    return () => {
      window.removeEventListener('focus', checkSuperuserLock);
      window.removeEventListener('arb-schools-updated', checkSuperuserLock);
      window.removeEventListener('storage', checkSuperuserLock);
    };
  }, [view, handleLogout]);

  const handleLoginSuccess = (
    role: ArbAuthRole,
    session: ArbUserSession,
    school?: ArbSchool
  ) => {
    setSessionNotice(null);
    lastTouchRef.current = Date.now();
    const nextView: ArbViewState = {
      role,
      session,
      school,
      enteredFromSuperAdmin: false,
      superAdminName: role === 'superadmin' ? session.nama : undefined,
    };
    persistArbSession(nextView);
    setView(nextView);
  };

  const handleEnterSchoolFromSuperAdmin = (school: ArbSchool) => {
    const isDemo = !school.gasApiUrl || !school.gasApiUrl.startsWith('http');
    activateArbSchoolContext(school, isDemo);
    lastTouchRef.current = Date.now();
    setView((prev) => ({
      role: 'school',
      session: {
        success: true,
        nama: prev?.superAdminName || 'Superuser',
        role: isDemo ? 'Superuser (Simulasi)' : 'Superuser Inspection',
        isDemo,
        isSuperAdminBypass: true,
      },
      school,
      enteredFromSuperAdmin: true,
      superAdminName: prev?.superAdminName || 'Superuser',
    }));
  };

  const handleBackToSuperAdmin = () => {
    lastTouchRef.current = Date.now();
    setView((prev) => ({
      role: 'superadmin',
      session: {
        success: true,
        nama: prev?.superAdminName || 'Superuser',
        role: 'Superuser ARB',
      },
    }));
  };

  if (!view) {
    return (
      <ArbLoginScreen
        initialNotice={sessionNotice}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  if (view.role === 'superadmin') {
    return (
      <ArbSuperAdminDashboard
        adminName={view.session.nama}
        onEnterSchool={handleEnterSchoolFromSuperAdmin}
        onLogout={() => handleLogout()}
      />
    );
  }

  return (
    <ArbSchoolDashboard
      session={view.session}
      school={view.school}
      onBackToSuperAdmin={view.enteredFromSuperAdmin ? handleBackToSuperAdmin : undefined}
      onLogout={() => handleLogout()}
    />
  );
};

export default ArbApp;
