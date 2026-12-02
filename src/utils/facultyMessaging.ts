import { User } from '@/types';

export interface FacultyAccessMessageOptions {
  faculty: User;
  passcode: string;
  portalUrl: string;
  collegeName?: string;
  collegeCode?: string;
  sender?: User | null;
  omitPasswordInEmail?: boolean;
}

export interface FacultyAccessMessages {
  emailSubject: string;
  emailBody: string;
  whatsappMessage: string;
  mailtoHref: string;
  gmailComposeHref: string;
  whatsappHref: string | null;
}

function getSenderRoleTitle(sender?: User | null): string {
  if (!sender) return 'Administration';
  if (sender.role === 'principal') return 'Principal';
  if (sender.role === 'hod') {
    return sender.departmentName
      ? `Head of Department, ${sender.departmentName}`
      : 'Head of Department';
  }
  return sender.designation || 'Administration';
}

function formatWhatsAppPhone(mobileNumber?: string): string | null {
  if (!mobileNumber) return null;
  const digits = mobileNumber.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/**
 * Builds plain-text, institutional onboarding messages for faculty members.
 * Uses clean human phrasing, no emojis, and full sender context to avoid email spam filters.
 */
export function buildFacultyAccessMessages({
  faculty,
  passcode,
  portalUrl,
  collegeName,
  collegeCode,
  sender,
  omitPasswordInEmail = false,
}: FacultyAccessMessageOptions): FacultyAccessMessages {
  const fullCollegeName =
    collegeName?.trim() || 'Gonna Institute of Information Technology and Sciences';
  const shortCode = collegeCode?.trim() || 'GIITS';
  const deptName = faculty.departmentName?.trim() || 'Academic Department';
  const cleanUrl = portalUrl.replace(/\/+$/, '');
  const senderRoleTitle = getSenderRoleTitle(sender);

  const empSegment = faculty.employeeId ? ` (${faculty.employeeId})` : '';
  const emailSubject = `${shortCode} FDAR Portal Access - ${faculty.fullName}${empSegment}`;

  const passcodeLine = omitPasswordInEmail
    ? 'Temporary Passcode: Provided separately via WhatsApp or the department office.'
    : `Temporary Passcode: ${passcode}`;

  const signatureLines = [
    'Regards,',
    sender?.fullName || `${shortCode} Administration`,
    senderRoleTitle,
    `${fullCollegeName} (${shortCode})`,
    sender?.email || '',
  ].filter(Boolean);

  const emailBody = [
    `Dear ${faculty.fullName},`,
    '',
    `Your faculty profile for the Faculty Daily Activity Register (FDAR) at ${fullCollegeName} has been set up under ${deptName}${faculty.employeeId ? ` (Employee ID: ${faculty.employeeId})` : ''}.`,
    '',
    'Sign-in details:',
    `Portal Address: ${cleanUrl}`,
    `Registered Email: ${faculty.email}`,
    passcodeLine,
    '',
    'For account security, please change your passcode from the Profile section after your first sign-in.',
    '',
    'If you need assistance or notice any correction needed in your details, please reply to this email or contact the department office.',
    '',
    ...signatureLines,
  ].join('\n');

  const whatsappMessage = [
    `${shortCode} - Faculty Daily Activity Register (FDAR)`,
    '',
    `Dear ${faculty.fullName},`,
    `Your FDAR portal access for ${deptName}${faculty.employeeId ? ` (ID: ${faculty.employeeId})` : ''} is active.`,
    '',
    `Portal: ${cleanUrl}`,
    `Email: ${faculty.email}`,
    `Passcode: ${passcode}`,
    '',
    'Kindly sign in and update your password from the Profile section.',
    `- ${sender?.fullName || shortCode} (${sender?.role === 'principal' ? 'Principal' : sender?.role === 'hod' ? 'HOD' : 'Office'}, ${shortCode})`,
  ].join('\n');

  const mailtoHref = `mailto:${encodeURIComponent(faculty.email)}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(emailBody)}`;

  const gmailComposeHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    faculty.email
  )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

  const waDigits = formatWhatsAppPhone(faculty.mobileNumber);
  const whatsappHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : null;

  return {
    emailSubject,
    emailBody,
    whatsappMessage,
    mailtoHref,
    gmailComposeHref,
    whatsappHref,
  };
}
