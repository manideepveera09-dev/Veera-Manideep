import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, LogIn, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import {
  CampusRole,
  PreferredContact,
  PublicItem,
  UserPrivateInfo,
  UserPublicProfile,
  VerificationClaim,
} from '../types/findit';

interface AccountRegistrationViewProps {
  isCloudAuth: boolean;
  isAdmin: boolean;
  demoRole: 'member' | 'admin';
  profile: UserPublicProfile | null;
  privateInfo: UserPrivateInfo | null;
  myItems: PublicItem[];
  myClaims: VerificationClaim[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (input: {
    displayName: string;
    department: string;
    campusRole: CampusRole;
    phone: string;
    preferredContact: PreferredContact;
  }) => Promise<void>;
  onToggleDemoRole: (role: 'member' | 'admin') => void;
}

export function AccountRegistrationView({
  isCloudAuth,
  isAdmin,
  demoRole,
  profile,
  privateInfo,
  myItems,
  myClaims,
  onSignInGoogle,
  onSignOut,
  onSaveProfile,
  onToggleDemoRole,
}: AccountRegistrationViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [department, setDepartment] = useState(profile?.department || '');
  const [campusRole, setCampusRole] = useState<CampusRole>(profile?.campusRole || 'student');
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [preferredContact, setPreferredContact] = useState<PreferredContact>(
    privateInfo?.preferredContact || 'email'
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile?.displayName || '');
    setDepartment(profile?.department || '');
    setCampusRole(profile?.campusRole || 'student');
    setPhone(privateInfo?.phone || '');
    setPreferredContact(privateInfo?.preferredContact || 'email');
  }, [profile, privateInfo]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setError(null);
    setSaving(true);
    setSavedBanner(null);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        department: department.trim(),
        campusRole,
        phone: phone.trim(),
        preferredContact,
      });
      setSavedBanner('Registration and privacy settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            User Registration &amp; Account Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Private contact details are isolated from public Lost &amp; Found reports and shared only after verified recovery.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCloudAuth ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          )}
        </div>
      </div>

      {/* Mode & Role Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            {isAdmin ? (
              <ShieldCheck className="w-4 h-4 text-blue-700" />
            ) : (
              <UserCheck className="w-4 h-4 text-emerald-700" />
            )}
            <span>
              {isCloudAuth ? 'Authenticated via Google (Cloud Firestore)' : 'Hackathon Demo Sandbox (Local Storage + Live Gemini Agents)'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Email: {privateInfo?.email || 'demo@findit.local'} · Role: {isAdmin ? 'Admin Reviewer' : 'Standard Member'}
          </p>
        </div>

        {!isCloudAuth && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => onToggleDemoRole('member')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                demoRole === 'member' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Member View
            </button>
            <button
              type="button"
              onClick={() => onToggleDemoRole('admin')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                demoRole === 'admin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Admin Reviewer
            </button>
          </div>
        )}
      </div>

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Member Registration Details
        </h2>

        {error && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </p>
        )}
        {savedBanner && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Display Name (Public)
            </label>
            <input
              id="reg-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="reg-dept" className="block text-xs font-semibold text-slate-700 mb-1">
              Department or Organization (Public)
            </label>
            <input
              id="reg-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g., Computer Science"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="reg-role" className="block text-xs font-semibold text-slate-700 mb-1">
              Affiliation Role
            </label>
            <select
              id="reg-role"
              value={campusRole}
              onChange={(e) => setCampusRole(e.target.value as CampusRole)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Staff</option>
              <option value="visitor">Visitor</option>
            </select>
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1">
              Private Phone (Isolated PII)
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 010-2030"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="reg-contact" className="block text-xs font-semibold text-slate-700 mb-1">
              Preferred Recovery Alert Channel
            </label>
            <select
              id="reg-contact"
              value={preferredContact}
              onChange={(e) => setPreferredContact(e.target.value as PreferredContact)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="in_app">In-App Notifications</option>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Registration'}
          </button>
        </div>
      </form>

      {/* User's Items & Claims Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            My Reported Items ({myItems.length})
          </h3>
          {myItems.length === 0 ? (
            <p className="text-xs text-slate-500">No items reported under this account yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {myItems.map((item) => (
                <li key={item.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 truncate">{item.title}</span>
                  <span className="text-slate-500 shrink-0">
                    {item.type} · {item.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            My Verification Claims ({myClaims.length})
          </h3>
          {myClaims.length === 0 ? (
            <p className="text-xs text-slate-500">No ownership claims submitted yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {myClaims.map((claim) => (
                <li key={claim.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-slate-700">{claim.id}</span>
                  <span className="text-slate-600 shrink-0">
                    {claim.verificationScore}% · {claim.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
