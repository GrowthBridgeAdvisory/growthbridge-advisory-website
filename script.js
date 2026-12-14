const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav-links");
if (toggle && nav) {
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "×" : "☰";
  });
  document.querySelectorAll(".nav-links a").forEach(link => link.addEventListener("click", () => {
    nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); toggle.textContent = "☰";
  }));
}
const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

// Current Apps Script Web App URL supplied by the site owner.
const GOOGLE_SHEETS_ENDPOINT = "https://script.google.com/macros/s/AKfycbxPAgolUREIFIMFFTbOcrhoAtvogQ9EGhBreMPSxDQXXEE9sQUcg_fOdS7wyrfegfdECw/exec";

function status(el, message, type) { el.textContent = message; el.className = `form-status ${type}`; }
async function send(payload) {
  const response = await fetch(GOOGLE_SHEETS_ENDPOINT, {
    method: "POST", mode: "cors", redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json();
  if (!result?.success) throw new Error(result?.message || "Submission failed");
  return result;
}
function values(form) {
  const result = {};
  new FormData(form).forEach((v, k) => { if (!(v instanceof File)) result[k] = v; });
  return result;
}
function setupBusiness() {
  const form = document.getElementById("contactForm"), out = document.getElementById("formStatus");
  if (!form || !out) return;
  const btn = form.querySelector('[type="submit"]'), label = btn.querySelector(".button-label"), original = label.textContent;
  form.addEventListener("submit", async e => {
    e.preventDefault(); if (!form.reportValidity()) return;
    if (form.elements.website.value.trim()) return status(out, "Unable to process this submission.", "error");
    const v = values(form);
    const payload = { action:"businessEnquiry", companyName:v.companyName, companyWebsite:v.companyWebsite, industry:v.industry,
      contactPerson:v.contactPerson, designation:v.designation, email:v.email, phone:v.phone, enquiryCategory:v.enquiryCategory,
      requirementSummary:v.requirementSummary, roleSkillDetails:v.roleSkillDetails, expectedTimeline:v.expectedTimeline,
      budget:v.budget, privacyConsent:form.elements.privacyConsent.checked, website:"" };
    btn.disabled = true; label.textContent = "Submitting…"; status(out, "Submitting your enquiry…", "pending");
    try {
      const r = await send(payload);
      status(out, `Your data has been successfully updated in our records. Reference: ${r.referenceId || "received"}.`, "success");
      form.reset();
    } catch (err) {
      console.error("GBA enquiry submission:", err);
      status(out, "We couldn't confirm that your enquiry was saved. Please try again or email ritusingh@growthbridgeadvisory.com. If already submitted, please check with us before resubmitting.", "error");
    } finally { btn.disabled = false; label.textContent = original; }
  });
}
function mimeFor(name) {
  const ext = name.toLowerCase().split(".").pop();
  return ({pdf:"application/pdf", doc:"application/msword", docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"})[ext] || "application/octet-stream";
}
function setupCandidate() {
  const form = document.getElementById("candidateForm"), out = document.getElementById("candidateFormStatus");
  if (!form || !out) return;
  const btn = form.querySelector('[type="submit"]'), label = btn.querySelector(".button-label"), original = label.textContent;
  form.addEventListener("submit", async e => {
    e.preventDefault(); if (!form.reportValidity()) return;
    if (form.elements.website.value.trim()) return status(out, "Unable to process this submission.", "error");
    const file = form.elements.resume.files?.[0];
    if (!file) return status(out, "Please attach your resume.", "error");
    if (!/\.(pdf|doc|docx)$/i.test(file.name)) return status(out, "Please upload a PDF, DOC or DOCX resume.", "error");
    if (file.size > 5 * 1024 * 1024) return status(out, "Your resume must be 5 MB or smaller.", "error");
    btn.disabled = true; label.textContent = "Uploading…"; status(out, "Uploading your profile and resume…", "pending");
    try {
      const v = values(form);
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = () => reject(new Error("Could not read resume"));
        reader.readAsDataURL(file);
      });
      const payload = { action:"candidateRegistration", fullName:v.fullName, email:v.email, mobile:v.mobile,
        currentDesignation:v.currentDesignation, currentOrganisation:v.currentOrganisation, totalExperience:v.totalExperience,
        relevantExperience:v.relevantExperience, primarySkills:v.primarySkills, secondarySkills:v.secondarySkills,
        technologyDomain:v.technologyDomain, certifications:v.certifications, availability:v.availability,
        onBench:form.elements.onBench.checked, servingNotice:form.elements.servingNotice.checked,
        activelyExploring:form.elements.activelyExploring.checked, currentCtc:v.currentCtc, expectedCtc:v.expectedCtc,
        currentCity:v.currentCity, preferredLocations:v.preferredLocations, workPreference:v.workPreference,
        linkedinUrl:v.linkedinUrl, talentConsent:form.elements.talentConsent.checked,
        marketingConsent:form.elements.marketingConsent.checked,
        resume:{fileName:file.name,mimeType:file.type || mimeFor(file.name),base64}, website:"" };
      const r = await send(payload);
      status(out, `Your data has been successfully updated in our records. Reference: ${r.referenceId || "received"}.`, "success");
      form.reset();
    } catch (err) {
      console.error("GBA candidate registration:", err);
      status(out, "We couldn't confirm that your profile was saved. Please try again or email ritusingh@growthbridgeadvisory.com. If already submitted, please check with us before resubmitting.", "error");
    } finally { btn.disabled = false; label.textContent = original; }
  });
}
setupBusiness(); setupCandidate();
