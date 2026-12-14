/**
 * Growth Bridge Advisory - Google Sheets MVP backend
 *
 * Data store: existing Google Spreadsheet
 * Resume storage: private Google Drive folder owned by the deploying account
 *
 * Deploy as Web App:
 *   Execute as: Me
 *   Who has access: Anyone
 *
 * IMPORTANT:
 * - Keep the spreadsheet and resume folder private. Do not publish either to the web.
 * - The web app is a public intake endpoint. Add CAPTCHA/anti-abuse controls before
 *   promoting the forms widely.
 * - Run setupGbaMvp() once from the Apps Script editor before deploying.
 */

const CONFIG = Object.freeze({
  SPREADSHEET_ID: '1x3LInKZLp7D1CJXXGICEXTe-ab3sS9artaeF5So6TCY',
  NOTIFICATION_EMAIL: 'ritusingh@growthbridgeadvisory.com',
  RESUME_FOLDER_NAME: 'GBA Candidate Resumes - Private',
  MAX_RESUME_BYTES: 5 * 1024 * 1024, // 5 MB application-level limit
  CONSENT_VERSION: 'GBA-TALENT-CONSENT-v1',
  TALENT_CONSENT_TEXT:
    'I voluntarily consent to Growth Bridge Advisory collecting and processing the personal and professional information I submit, including my resume, skills, experience, compensation and availability, for talent-pool management and consideration for relevant employment opportunities. I understand that my information will be shared with prospective employers only where relevant and with appropriate authorisation, in accordance with the Privacy Policy. I may request access, correction or withdrawal of consent through the designated contact channel.'
});

const SHEETS = {
  CANDIDATES: {
    name: 'Candidates',
    headers: [
      'Submission ID', 'Submitted At', 'Full Name', 'Email', 'Mobile',
      'Current Designation', 'Current Organisation', 'Total Experience (Years)',
      'Relevant Experience (Years)', 'Primary Skills', 'Secondary Skills',
      'Technology / Domain', 'Certifications', 'Availability',
      'Currently on Bench', 'Serving Notice', 'Actively Exploring',
      'Current CTC', 'Expected CTC', 'Current City', 'Preferred Locations',
      'Work Preference', 'LinkedIn URL', 'Resume File ID', 'Resume File Name',
      'Talent Consent', 'Consent Version', 'Consent Text', 'Consent Timestamp',
      'Marketing Consent', 'Marketing Consent Timestamp', 'Profile Status',
      'Last Updated'
    ]
  },
  BUSINESS: {
    name: 'Business Enquiries',
    headers: [
      'Enquiry ID', 'Submitted At', 'Company Name', 'Company Website',
      'Industry', 'Contact Person', 'Designation', 'Official Email', 'Phone',
      'Enquiry Category', 'Requirement Summary', 'Role / Skill Details',
      'Expected Timeline', 'Budget (Optional)', 'Privacy Consent',
      'Privacy Consent Timestamp', 'Lead Status', 'Last Updated'
    ]
  },
  CONSENT: {
    name: 'Consent Log',
    headers: [
      'Record ID', 'Record Type', 'Email', 'Consent Type', 'Consent Given',
      'Consent Version', 'Consent Wording', 'Captured At', 'Source'
    ]
  },
  ACTIVITY: {
    name: 'Activity Log',
    headers: [
      'Activity ID', 'Timestamp', 'Actor', 'Record Type', 'Record ID',
      'Action', 'Notes'
    ]
  }
};

function setupGbaMvp() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  Object.keys(SHEETS).forEach(key => {
    const spec = SHEETS[key];
    let sh = ss.getSheetByName(spec.name);
    if (!sh) sh = ss.insertSheet(spec.name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, spec.headers.length).setFontWeight('bold');
      sh.autoResizeColumns(1, spec.headers.length);
    } else {
      // Do not overwrite existing data or silently change an existing schema.
      const current = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1))
        .getDisplayValues()[0].filter(String);
      const missing = spec.headers.filter(h => !current.includes(h));
      if (missing.length) {
        throw new Error(
          'Sheet "' + spec.name + '" already has a different header row. ' +
          'Review it manually before running setup again. Missing: ' + missing.join(', ')
        );
      }
    }
  });

  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty('GBA_RESUME_FOLDER_ID');
  let folder;
  if (folderId) {
    try { folder = DriveApp.getFolderById(folderId); } catch (e) { folder = null; }
  }
  if (!folder) {
    folder = DriveApp.createFolder(CONFIG.RESUME_FOLDER_NAME);
    props.setProperty('GBA_RESUME_FOLDER_ID', folder.getId());
  }

  logActivity_('SYSTEM', 'SETUP', 'GBA', 'MVP_SETUP', 'Sheets and private resume folder initialised');
  return {
    success: true,
    message: 'GBA MVP sheets and private resume folder are ready.',
    resumeFolderId: folder.getId()
  };
}

function doGet() {
  return jsonOutput_({
    success: true,
    service: 'Growth Bridge Advisory Website API',
    message: 'API is running.',
    supportedActions: ['candidateRegistration', 'businessEnquiry', 'adminLogin', 'adminList']
  });
}

/** Run once from the Apps Script editor to set the private admin password. */
function configureGbaAdminPassword() {
  const password = Browser.inputBox(
    'GBA Admin Password',
    'Enter a strong password (at least 14 characters). It will be stored as a salted SHA-256 hash.',
    Browser.Buttons.OK_CANCEL
  );
  if (password === 'cancel' || password === '') return;
  if (password.length < 14) throw new Error('Use an admin password of at least 14 characters.');
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const hash = adminPasswordHash_(salt, password);
  PropertiesService.getScriptProperties().setProperties({
    GBA_ADMIN_PASSWORD_SALT: salt,
    GBA_ADMIN_PASSWORD_HASH: hash
  }, true);
  SpreadsheetApp.getUi().alert('GBA admin password configured. Deploy a new Web App version.');
}

function adminPasswordHash_(salt, password) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, salt + ':' + password, Utilities.Charset.UTF_8
  );
  return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function adminLogin_(payload) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('GBA_ADMIN_PASSWORD_SALT');
  const expected = props.getProperty('GBA_ADMIN_PASSWORD_HASH');
  if (!salt || !expected) throw new Error('Admin access is not configured. Run configureGbaAdminPassword().');
  const cache = CacheService.getScriptCache();
  const actual = adminPasswordHash_(salt, String(payload.password || ''));
  if (actual !== expected) throw new Error('Invalid admin password.');
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('gba_admin_session_' + token, 'valid', 21600);
  return { success: true, token: token, expiresIn: 21600 };
}

function requireAdmin_(token) {
  if (!token || CacheService.getScriptCache().get('gba_admin_session_' + token) !== 'valid') {
    throw new Error('Your admin session has expired. Please sign in again.');
  }
}

function adminList_(payload) {
  requireAdmin_(payload.token);
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  return {
    success: true,
    candidates: readAdminRows_(ss.getSheetByName('Candidates'), 'candidate'),
    enquiries: readAdminRows_(ss.getSheetByName('Business Enquiries'), 'enquiry'),
    generatedAt: new Date().toISOString()
  };
}

function readAdminRows_(sheet, type) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getDisplayValues();
  const headers = values.shift();
  const index = {};
  headers.forEach((h, i) => index[h] = i);
  const pick = (row, header) => index[header] === undefined ? '' : row[index[header]];
  return values.slice(-500).reverse().map(row => {
    if (type === 'candidate') return {
      id: pick(row, 'Submission ID'), submittedAt: pick(row, 'Submitted At'),
      fullName: pick(row, 'Full Name'), email: pick(row, 'Email'), mobile: pick(row, 'Mobile'),
      designation: pick(row, 'Current Designation'), organisation: pick(row, 'Current Organisation'),
      totalExperience: pick(row, 'Total Experience (Years)'), relevantExperience: pick(row, 'Relevant Experience (Years)'),
      primarySkills: pick(row, 'Primary Skills'), secondarySkills: pick(row, 'Secondary Skills'),
      technologyDomain: pick(row, 'Technology / Domain'), certifications: pick(row, 'Certifications'),
      availability: pick(row, 'Availability'), onBench: pick(row, 'Currently on Bench'),
      servingNotice: pick(row, 'Serving Notice'), activelyExploring: pick(row, 'Actively Exploring'),
      currentCtc: pick(row, 'Current CTC'), expectedCtc: pick(row, 'Expected CTC'),
      city: pick(row, 'Current City'), preferredLocations: pick(row, 'Preferred Locations'),
      workPreference: pick(row, 'Work Preference'), linkedinUrl: pick(row, 'LinkedIn URL'),
      resumeFileId: pick(row, 'Resume File ID'), resumeFileName: pick(row, 'Resume File Name'),
      profileStatus: pick(row, 'Profile Status'), talentConsent: pick(row, 'Talent Consent'),
      marketingConsent: pick(row, 'Marketing Consent')
    };
    return {
      id: pick(row, 'Enquiry ID'), submittedAt: pick(row, 'Submitted At'),
      companyName: pick(row, 'Company Name'), companyWebsite: pick(row, 'Company Website'),
      industry: pick(row, 'Industry'), contactPerson: pick(row, 'Contact Person'),
      designation: pick(row, 'Designation'), email: pick(row, 'Official Email'), phone: pick(row, 'Phone'),
      category: pick(row, 'Enquiry Category'), requirementSummary: pick(row, 'Requirement Summary'),
      roleSkillDetails: pick(row, 'Role / Skill Details'), expectedTimeline: pick(row, 'Expected Timeline'),
      budget: pick(row, 'Budget (Optional)'), privacyConsent: pick(row, 'Privacy Consent'),
      leadStatus: pick(row, 'Lead Status')
    };
  });
}


function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const payload = parsePayload_(e);
    if (!payload || !payload.action) {
      return jsonOutput_({ success: false, message: 'Missing action.' });
    }

    if (payload.action === 'adminLogin') return jsonOutput_(adminLogin_(payload));
    if (payload.action === 'adminList') return jsonOutput_(adminList_(payload));

    // Honeypot field: bots often fill hidden fields. Silently reject.
    if (payload.website || payload.company_fax) {
      return jsonOutput_({ success: true, message: 'Submission received.' });
    }

    lock.waitLock(20000);
    let result;
    if (payload.action === 'candidateRegistration') {
      result = saveCandidate_(payload);
    } else if (payload.action === 'businessEnquiry') {
      result = saveBusinessEnquiry_(payload);
    } else {
      result = { success: false, message: 'Unsupported action.' };
    }
    lock.releaseLock();
    return jsonOutput_(result);
  } catch (err) {
    try { if (lock.hasLock()) lock.releaseLock(); } catch (_) {}
    console.error(err && err.stack ? err.stack : err);
    return jsonOutput_({
      success: false,
      message: err && err.message ? err.message : 'We could not process your request.'
    });
  }
}

function saveCandidate_(p) {
  const name = required_(p.fullName, 'Full name');
  const email = validEmail_(p.email);
  const mobile = required_(p.mobile, 'Mobile number');
  const consent = p.talentConsent === true || String(p.talentConsent).toLowerCase() === 'true';
  if (!consent) throw new Error('Talent-pool consent is required.');

  const resume = saveResume_(p.resume);
  const now = new Date();
  const id = 'GBA-CAN-' + Utilities.getUuid();

  const row = [
    id, now, name, email, mobile,
    clean_(p.currentDesignation), clean_(p.currentOrganisation),
    clean_(p.totalExperience), clean_(p.relevantExperience),
    clean_(p.primarySkills), clean_(p.secondarySkills),
    clean_(p.technologyDomain), clean_(p.certifications),
    clean_(p.availability), bool_(p.onBench), bool_(p.servingNotice),
    bool_(p.activelyExploring), clean_(p.currentCtc), clean_(p.expectedCtc),
    clean_(p.currentCity), clean_(p.preferredLocations),
    clean_(p.workPreference), clean_(p.linkedinUrl),
    resume ? resume.id : '', resume ? resume.name : '',
    true, CONFIG.CONSENT_VERSION, CONFIG.TALENT_CONSENT_TEXT, now,
    bool_(p.marketingConsent), bool_(p.marketingConsent) ? now : '',
    'New', now
  ];

  appendRow_('Candidates', row);
  appendConsent_(id, 'CANDIDATE', email, 'TALENT_POOL', true,
    CONFIG.CONSENT_VERSION, CONFIG.TALENT_CONSENT_TEXT, now);
  appendConsent_(id, 'CANDIDATE', email, 'MARKETING',
    bool_(p.marketingConsent), 'GBA-MARKETING-v1',
    'Optional newsletter and career updates consent.', now);

  sendCandidateAcknowledgement_(email, name);
  sendInternalNotification_(
    'New candidate registration - ' + name,
    'A candidate has registered in the GBA talent network.\n\n' +
    'Candidate ID: ' + id + '\nName: ' + name + '\nEmail: ' + email +
    '\nMobile: ' + mobile + '\nAvailability: ' + clean_(p.availability) +
    '\nResume stored privately: ' + (resume ? 'Yes' : 'No') +
    '\n\nOpen the restricted Candidates sheet to review the profile.'
  );

  return { success: true, message: 'Your profile has been submitted.', referenceId: id };
}

function saveBusinessEnquiry_(p) {
  const company = required_(p.companyName, 'Company name');
  const contact = required_(p.contactPerson, 'Contact person');
  const email = validEmail_(p.email);
  const summary = required_(p.requirementSummary, 'Requirement summary');
  const consent = p.privacyConsent === true || String(p.privacyConsent).toLowerCase() === 'true';
  if (!consent) throw new Error('Privacy consent is required.');

  const now = new Date();
  const id = 'GBA-ENQ-' + Utilities.getUuid();
  const row = [
    id, now, company, clean_(p.companyWebsite), clean_(p.industry),
    contact, clean_(p.designation), email, clean_(p.phone),
    clean_(p.enquiryCategory), summary, clean_(p.roleSkillDetails),
    clean_(p.expectedTimeline), clean_(p.budget), true, now, 'New', now
  ];
  appendRow_('Business Enquiries', row);
  appendConsent_(id, 'BUSINESS_ENQUIRY', email, 'PRIVACY', true,
    'GBA-BUSINESS-PRIVACY-v1',
    'I have read the Privacy Notice and agree that GBA may use these details to respond to my enquiry.',
    now);

  sendBusinessAcknowledgement_(email, contact);
  sendInternalNotification_(
    'New business enquiry - ' + company,
    'A new business enquiry has been received.\n\nEnquiry ID: ' + id +
    '\nCompany: ' + company + '\nContact: ' + contact + '\nEmail: ' + email +
    '\nCategory: ' + clean_(p.enquiryCategory) +
    '\n\nRequirement:\n' + summary +
    '\n\nOpen the restricted Business Enquiries sheet to review.'
  );
  return { success: true, message: 'Your enquiry has been submitted.', referenceId: id };
}

function saveResume_(resume) {
  if (!resume || !resume.base64) return null;
  const mime = String(resume.mimeType || '').toLowerCase();
  const originalName = String(resume.fileName || 'resume').replace(/[^\w.\- ]/g, '_');
  const ext = originalName.split('.').pop().toLowerCase();
  const allowed = {
    pdf: ['application/pdf'],
    doc: ['application/msword', 'application/octet-stream'],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
           'application/octet-stream']
  };
  if (!allowed[ext] || allowed[ext].indexOf(mime) === -1) {
    throw new Error('Resume must be a PDF, DOC or DOCX file.');
  }

  const bytes = Utilities.base64Decode(String(resume.base64));
  if (bytes.length > CONFIG.MAX_RESUME_BYTES) {
    throw new Error('Resume exceeds the 5 MB upload limit.');
  }
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty('GBA_RESUME_FOLDER_ID');
  if (!folderId) throw new Error('Resume folder is not configured. Run setupGbaMvp().');

  const blob = Utilities.newBlob(bytes, mime, originalName);
  const file = DriveApp.getFolderById(folderId).createFile(blob);
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return { id: file.getId(), name: file.getName() };
}

function appendRow_(sheetName, row) {
  const sh = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID).getSheetByName(sheetName);
  if (!sh) throw new Error('Missing sheet: ' + sheetName + '. Run setupGbaMvp().');
  sh.appendRow(row);
}

function appendConsent_(id, type, email, consentType, given, version, wording, at) {
  appendRow_('Consent Log', [
    id, type, email, consentType, given, version, wording, at,
    'Growth Bridge Advisory Website'
  ]);
}

function sendCandidateAcknowledgement_(email, name) {
  MailApp.sendEmail({
    to: email,
    subject: 'We received your Growth Bridge Advisory talent profile',
    body: 'Dear ' + name + ',\n\nThank you for registering with the Growth Bridge Advisory talent network. We have received your profile. Our team may contact you if a relevant opportunity matches your experience and preferences.\n\nRegards,\nGrowth Bridge Advisory'
  });
}

function sendBusinessAcknowledgement_(email, name) {
  MailApp.sendEmail({
    to: email,
    subject: 'We received your enquiry - Growth Bridge Advisory',
    body: 'Dear ' + name + ',\n\nThank you for contacting Growth Bridge Advisory. We have received your enquiry and our team will review it and get back to you.\n\nRegards,\nGrowth Bridge Advisory'
  });
}

function sendInternalNotification_(subject, body) {
  MailApp.sendEmail(CONFIG.NOTIFICATION_EMAIL, subject, body);
}

function logActivity_(actor, action, type, id, notes) {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sh = ss.getSheetByName('Activity Log');
  if (sh) sh.appendRow([Utilities.getUuid(), new Date(), actor, type, id, action, notes || '']);
}

function parsePayload_(e) {
  if (!e || !e.postData || !e.postData.contents) return {};
  const raw = e.postData.contents;
  try { return JSON.parse(raw); } catch (_) {}
  // Supports application/x-www-form-urlencoded posts with a "payload" field.
  if (e.parameter && e.parameter.payload) {
    try { return JSON.parse(e.parameter.payload); } catch (_) {}
  }
  throw new Error('Invalid request payload.');
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function required_(value, label) {
  const s = String(value == null ? '' : value).trim();
  if (!s) throw new Error(label + ' is required.');
  return s.slice(0, 5000);
}

function validEmail_(value) {
  const s = required_(value, 'Email address');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new Error('Enter a valid email address.');
  return s.toLowerCase();
}

function clean_(value) {
  if (value == null) return '';
  // Prevent spreadsheet formula injection.
  let s = String(value).trim().slice(0, 5000);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function bool_(value) {
  return value === true || String(value).toLowerCase() === 'true' || value === 'on';
}
