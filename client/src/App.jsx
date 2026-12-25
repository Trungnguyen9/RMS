import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import JobsPublic from './pages/public/JobsPublic.jsx';
import CandidateProfile from './pages/candidate/CandidateProfile.jsx';
import CandidateApplications from './pages/candidate/CandidateApplications.jsx';
import CandidateOffers from './pages/candidate/CandidateOffers.jsx';
import CompanyJobs from './pages/recruiter/CompanyJobs.jsx';
import CompanyApplications from './pages/recruiter/CompanyApplications.jsx';
import CompanyInterviews from './pages/recruiter/CompanyInterviews.jsx';
import CompanyOffers from './pages/recruiter/CompanyOffers.jsx';
import CompanySettings from './pages/company/CompanySettings.jsx';
import InterviewerInterviews from './pages/interviewer/InterviewerInterviews.jsx';
import AdminCompanies from './pages/admin/AdminCompanies.jsx';
import AdminCategories from './pages/admin/AdminCategories.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<Layout />}>
        {/* Public Job Browsing (Decision D3) */}
        <Route path="/" element={<Navigate to="/jobs" replace />} />
        <Route path="/jobs" element={<JobsPublic />} />

        {/* Authenticated Common */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
        </Route>

        {/* Candidate */}
        <Route element={<ProtectedRoute globalRoles={['candidate']} />}>
          <Route path="/candidate/profile" element={<CandidateProfile />} />
          <Route path="/candidate/applications" element={<CandidateApplications />} />
          <Route path="/candidate/offers" element={<CandidateOffers />} />
        </Route>

        {/* Company Recruiter / Admin */}
        <Route element={<ProtectedRoute companyRoles={['company_admin', 'recruiter']} />}>
          <Route path="/company/jobs" element={<CompanyJobs />} />
          <Route path="/company/applications" element={<CompanyApplications />} />
          <Route path="/company/interviews" element={<CompanyInterviews />} />
          <Route path="/company/offers" element={<CompanyOffers />} />
        </Route>

        {/* Company Admin only */}
        <Route element={<ProtectedRoute companyRoles={['company_admin']} />}>
          <Route path="/company/members" element={<CompanySettings />} />
        </Route>

        {/* Interviewer */}
        <Route element={<ProtectedRoute requireInterviewer />}>
          <Route path="/interviewer/interviews" element={<InterviewerInterviews />} />
        </Route>

        {/* Platform Admin */}
        <Route element={<ProtectedRoute globalRoles={['platform_admin']} />}>
          <Route path="/admin/companies" element={<AdminCompanies />} />
          <Route path="/admin/categories" element={<AdminCategories />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/jobs" replace />} />
    </Routes>
  );
}
