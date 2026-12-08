"use client";

import React, { useState } from "react";
import {
  User,
  Users,
  MapPin,
  ShieldCheck,
  Landmark,
  GraduationCap,
  Upload,
  Eye,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Save,
  Send,
  FileSpreadsheet,
  XCircle,
  Unlock,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge, Btn, Card, CardHeader } from "@/components/ui";
import { Field, Modal, inputCls, useToast } from "@/components/interactive";
import type { OnboardingData } from "@/lib/onboarding";

interface EmployeeInfo {
  id: number;
  name: string;
  email: string;
  code: string;
  dept: string;
  title: string;
  joined?: string;
}

interface OnboardingFormProps {
  mode: "employee" | "hr";
  employee: EmployeeInfo;
  initialData: OnboardingData;
  onRefresh: () => Promise<void> | void;
  onDownloadExcel?: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

function FileUploadField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
}) {
  const toast = useToast();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast("File size must be under 5 MB");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onChange(dataUrl);
      toast(`${label} attached`);
    } catch {
      toast("Failed to read file");
    }
  };

  return (
    <div>
      <label className="label mb-1 block">{label}</label>
      <div className="flex flex-wrap items-center gap-2">
        {!disabled && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition">
            <Upload className="h-3.5 w-3.5" />
            <span>{value ? "Replace file" : "Upload file"}</span>
            <input
              type="file"
              accept="image/*,.pdf"
              className="hidden"
              onChange={handleFile}
            />
          </label>
        )}

        {value ? (
          <a
            href={value}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>View uploaded file</span>
          </a>
        ) : (
          <span className="text-xs text-slate-400">No file uploaded</span>
        )}
      </div>
    </div>
  );
}

export default function OnboardingForm({
  mode,
  employee,
  initialData,
  onRefresh,
  onDownloadExcel,
}: OnboardingFormProps) {
  const toast = useToast();
  const [form, setForm] = useState<OnboardingData>(initialData);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectRemarks, setRejectRemarks] = useState("");

  const isLocked = mode === "employee" && form.status === "Verified";

  const update = <K extends keyof OnboardingData>(key: K, value: OnboardingData[K]) => {
    if (isLocked) return;
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "sameAsCurrent" && value === true) {
        next.permanentAddress = prev.currentAddress;
        next.permanentCity = prev.currentCity;
        next.permanentState = prev.currentState;
        next.permanentPincode = prev.currentPincode;
      }
      return next;
    });
  };

  const handleSameAsCurrent = (checked: boolean) => {
    if (isLocked) return;
    setForm((prev) => ({
      ...prev,
      sameAsCurrent: checked,
      ...(checked
        ? {
            permanentAddress: prev.currentAddress,
            permanentCity: prev.currentCity,
            permanentState: prev.currentState,
            permanentPincode: prev.currentPincode,
          }
        : {}),
    }));
  };

  const handleEmployeeAction = async (action: "draft" | "submit") => {
    if (isLocked) return;
    setSaving(true);
    try {
      const res = await fetch("/api/employee/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, data: form }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save onboarding");
      toast(json.message || "Saved successfully");
      await onRefresh();
    } catch (err: any) {
      toast(err.message || "Error saving onboarding");
    } finally {
      setSaving(false);
    }
  };

  const handleHrSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/hr/onboarding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: employee.id, data: form }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update onboarding");
      toast(json.message || "Changes saved");
      await onRefresh();
    } catch (err: any) {
      toast(err.message || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  const handleHrStatusAction = async (action: "verify" | "reject" | "reopen", remarks?: string) => {
    setVerifying(true);
    try {
      // Save any pending edits first before verifying
      if (action === "verify") {
        await fetch("/api/hr/onboarding", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: employee.id, data: form }),
        });
      }

      const res = await fetch("/api/hr/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: employee.id, action, remarks }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Status update failed");
      toast(json.message || "Status updated");
      setRejectModal(false);
      setRejectRemarks("");
      await onRefresh();
    } catch (err: any) {
      toast(err.message || "Action failed");
    } finally {
      setVerifying(false);
    }
  };

  const statusTone =
    form.status === "Verified"
      ? "green"
      : form.status === "Submitted"
      ? "blue"
      : form.status === "Rejected"
      ? "rose"
      : "amber";

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
          form.status === "Verified"
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            : form.status === "Submitted"
            ? "border-sky-200 bg-sky-50/70 text-sky-950"
            : form.status === "Rejected"
            ? "border-rose-200 bg-rose-50/70 text-rose-950"
            : "border-amber-200 bg-amber-50/70 text-amber-950"
        }`}
      >
        <div className="flex items-start gap-3">
          {form.status === "Verified" ? (
            <Lock className="h-5 w-5 text-emerald-700 mt-0.5 shrink-0" />
          ) : form.status === "Submitted" ? (
            <Clock className="h-5 w-5 text-sky-700 mt-0.5 shrink-0" />
          ) : form.status === "Rejected" ? (
            <AlertTriangle className="h-5 w-5 text-rose-700 mt-0.5 shrink-0" />
          ) : (
            <Clock className="h-5 w-5 text-amber-700 mt-0.5 shrink-0" />
          )}
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm">
                {employee.name} ({employee.code})
              </span>
              <Badge tone={statusTone}>{form.status}</Badge>
            </div>
            <p className="text-xs opacity-85">
              {mode === "employee" && form.status === "Verified" && (
                <>
                  Your onboarding details have been verified and locked by HR
                  {form.verifiedAt ? ` on ${form.verifiedAt.split(" ")[0]}` : ""}. Contact HR if any updates are required.
                </>
              )}
              {mode === "employee" && form.status === "Submitted" && (
                <>Submitted for HR verification. You can still update details until HR verifies and locks your profile.</>
              )}
              {mode === "employee" && form.status === "Rejected" && (
                <>
                  HR requested updates: <b>{form.hrRemarks || "Please review your details and resubmit."}</b>
                </>
              )}
              {mode === "employee" && form.status === "Pending" && (
                <>Please fill in your complete onboarding details, upload required proofs, and submit for HR verification.</>
              )}
              {mode === "hr" && (
                <>
                  {employee.dept} · {employee.title} · {employee.email}
                  {form.submittedAt ? ` · Submitted: ${form.submittedAt.split(" ")[0]}` : " · Not yet submitted"}
                  {form.verifiedAt ? ` · Verified: ${form.verifiedAt.split(" ")[0]}` : ""}
                </>
              )}
            </p>
          </div>
        </div>

        {mode === "hr" && (
          <div className="flex flex-wrap items-center gap-2">
            {onDownloadExcel && (
              <Btn variant="outline" size="sm" icon={FileSpreadsheet} onClick={onDownloadExcel}>
                Download Excel
              </Btn>
            )}
            <Btn variant="outline" size="sm" icon={Save} disabled={saving} onClick={handleHrSave}>
              {saving ? "Saving..." : "Save Edits"}
            </Btn>
            {form.status !== "Verified" ? (
              <>
                <Btn
                  variant="outline"
                  size="sm"
                  icon={XCircle}
                  disabled={verifying}
                  onClick={() => setRejectModal(true)}
                >
                  Request Changes
                </Btn>
                <Btn
                  size="sm"
                  icon={CheckCircle2}
                  disabled={verifying}
                  onClick={() => handleHrStatusAction("verify")}
                >
                  {verifying ? "Verifying..." : "Verify & Lock"}
                </Btn>
              </>
            ) : (
              <Btn
                variant="outline"
                size="sm"
                icon={Unlock}
                disabled={verifying}
                onClick={() => handleHrStatusAction("reopen")}
              >
                Unlock for Employee
              </Btn>
            )}
          </div>
        )}
      </div>

      {/* SECTION 1: PERSONAL INFORMATION */}
      <Card>
        <CardHeader
          title="1. Personal Information"
          desc="Basic identity, contact details, and passport-size photograph."
          action={<User className="h-4 w-4 text-slate-400" />}
        />
        <div className="p-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Full Name (as per ID) *">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.fullName}
              onChange={(e) => update("fullName", e.target.value)}
            />
          </Field>

          <Field label="Date of Birth">
            <input
              type="date"
              disabled={isLocked}
              className={inputCls}
              value={form.dateOfBirth}
              onChange={(e) => update("dateOfBirth", e.target.value)}
            />
          </Field>

          <Field label="Gender">
            <select
              disabled={isLocked}
              className={inputCls}
              value={form.gender}
              onChange={(e) => update("gender", e.target.value)}
            >
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </Field>

          <Field label="Blood Group">
            <select
              disabled={isLocked}
              className={inputCls}
              value={form.bloodGroup}
              onChange={(e) => update("bloodGroup", e.target.value)}
            >
              <option value="">Select blood group</option>
              {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Marital Status">
            <select
              disabled={isLocked}
              className={inputCls}
              value={form.maritalStatus}
              onChange={(e) => update("maritalStatus", e.target.value)}
            >
              <option value="">Select status</option>
              <option value="Single">Single</option>
              <option value="Married">Married</option>
              <option value="Other">Other</option>
            </select>
          </Field>

          <Field label="Nationality">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.nationality}
              onChange={(e) => update("nationality", e.target.value)}
            />
          </Field>

          <Field label="Personal Email">
            <input
              type="email"
              disabled={isLocked}
              className={inputCls}
              value={form.personalEmail}
              onChange={(e) => update("personalEmail", e.target.value)}
            />
          </Field>

          <Field label="Mobile Phone">
            <input
              type="tel"
              disabled={isLocked}
              className={inputCls}
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
            />
          </Field>

          <Field label="Alternate Phone">
            <input
              type="tel"
              disabled={isLocked}
              className={inputCls}
              value={form.alternatePhone}
              onChange={(e) => update("alternatePhone", e.target.value)}
            />
          </Field>

          <div className="sm:col-span-2 lg:col-span-3 pt-1">
            <FileUploadField
              label="Passport-Size Photograph"
              value={form.photoUrl}
              disabled={isLocked}
              onChange={(v) => update("photoUrl", v)}
            />
          </div>
        </div>
      </Card>

      {/* SECTION 2: FAMILY & EMERGENCY CONTACT */}
      <Card>
        <CardHeader
          title="2. Family & Emergency Contact Details"
          desc="Parent details and primary emergency contact person."
          action={<Users className="h-4 w-4 text-slate-400" />}
        />
        <div className="p-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Father's Full Name *">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.fatherName}
              onChange={(e) => update("fatherName", e.target.value)}
            />
          </Field>

          <Field label="Father's Occupation">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.fatherOccupation}
              onChange={(e) => update("fatherOccupation", e.target.value)}
            />
          </Field>

          <div className="hidden lg:block" />

          <Field label="Mother's Full Name *">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.motherName}
              onChange={(e) => update("motherName", e.target.value)}
            />
          </Field>

          <Field label="Mother's Occupation">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.motherOccupation}
              onChange={(e) => update("motherOccupation", e.target.value)}
            />
          </Field>

          <div className="hidden lg:block" />

          <Field label="Emergency Contact Name">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.emergencyContactName}
              onChange={(e) => update("emergencyContactName", e.target.value)}
            />
          </Field>

          <Field label="Relationship">
            <input
              type="text"
              disabled={isLocked}
              placeholder="e.g. Father, Mother, Spouse"
              className={inputCls}
              value={form.emergencyContactRelation}
              onChange={(e) => update("emergencyContactRelation", e.target.value)}
            />
          </Field>

          <Field label="Emergency Contact Phone">
            <input
              type="tel"
              disabled={isLocked}
              className={inputCls}
              value={form.emergencyContactPhone}
              onChange={(e) => update("emergencyContactPhone", e.target.value)}
            />
          </Field>
        </div>
      </Card>

      {/* SECTION 3: ADDRESS DETAILS */}
      <Card>
        <CardHeader
          title="3. Current & Permanent Address"
          desc="Residential address details for official records and correspondence."
          action={<MapPin className="h-4 w-4 text-slate-400" />}
        />
        <div className="p-5 space-y-6">
          {/* Current Address */}
          <div className="space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Current Residential Address
            </h4>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <Field label="Street / Flat / Building *">
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    className={inputCls}
                    value={form.currentAddress}
                    onChange={(e) => update("currentAddress", e.target.value)}
                  />
                </Field>
              </div>
              <Field label="City">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.currentCity}
                  onChange={(e) => update("currentCity", e.target.value)}
                />
              </Field>
              <Field label="State">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.currentState}
                  onChange={(e) => update("currentState", e.target.value)}
                />
              </Field>
              <Field label="Pincode">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.currentPincode}
                  onChange={(e) => update("currentPincode", e.target.value)}
                />
              </Field>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Permanent Address
              </h4>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isLocked}
                  checked={form.sameAsCurrent}
                  onChange={(e) => handleSameAsCurrent(e.target.checked)}
                  className="h-4 w-4 accent-pine rounded"
                />
                <span>Same as current address</span>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <Field label="Street / Village / Building *">
                  <textarea
                    rows={2}
                    disabled={isLocked || form.sameAsCurrent}
                    className={inputCls}
                    value={form.permanentAddress}
                    onChange={(e) => update("permanentAddress", e.target.value)}
                  />
                </Field>
              </div>
              <Field label="City">
                <input
                  type="text"
                  disabled={isLocked || form.sameAsCurrent}
                  className={inputCls}
                  value={form.permanentCity}
                  onChange={(e) => update("permanentCity", e.target.value)}
                />
              </Field>
              <Field label="State">
                <input
                  type="text"
                  disabled={isLocked || form.sameAsCurrent}
                  className={inputCls}
                  value={form.permanentState}
                  onChange={(e) => update("permanentState", e.target.value)}
                />
              </Field>
              <Field label="Pincode">
                <input
                  type="text"
                  disabled={isLocked || form.sameAsCurrent}
                  className={inputCls}
                  value={form.permanentPincode}
                  onChange={(e) => update("permanentPincode", e.target.value)}
                />
              </Field>
            </div>
          </div>
        </div>
      </Card>

      {/* SECTION 4: IDENTITY & KYC PROOFS */}
      <Card>
        <CardHeader
          title="4. Identity & KYC Proofs"
          desc="Government-issued ID numbers and scanned document copies."
          action={<ShieldCheck className="h-4 w-4 text-slate-400" />}
        />
        <div className="p-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
            <Field label="Aadhaar Number">
              <input
                type="text"
                disabled={isLocked}
                placeholder="XXXX-XXXX-XXXX"
                className={inputCls}
                value={form.aadhaarNumber}
                onChange={(e) => update("aadhaarNumber", e.target.value)}
              />
            </Field>
            <FileUploadField
              label="Aadhaar Card Copy (PDF / Image)"
              value={form.aadhaarDocUrl}
              disabled={isLocked}
              onChange={(v) => update("aadhaarDocUrl", v)}
            />
          </div>

          <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
            <Field label="PAN Number">
              <input
                type="text"
                disabled={isLocked}
                placeholder="ABCDE1234F"
                className={`${inputCls} uppercase`}
                value={form.panNumber}
                onChange={(e) => update("panNumber", e.target.value.toUpperCase())}
              />
            </Field>
            <FileUploadField
              label="PAN Card Copy (PDF / Image)"
              value={form.panDocUrl}
              disabled={isLocked}
              onChange={(v) => update("panDocUrl", v)}
            />
          </div>

          <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4 sm:col-span-2">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Additional ID Proof Type">
                <select
                  disabled={isLocked}
                  className={inputCls}
                  value={form.idProofType}
                  onChange={(e) => update("idProofType", e.target.value)}
                >
                  <option value="Driving License">Driving License</option>
                  <option value="Passport">Passport</option>
                  <option value="Voter ID">Voter ID</option>
                  <option value="Other Govt ID">Other Govt ID</option>
                </select>
              </Field>

              <Field label="ID Proof Number">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.idProofNumber}
                  onChange={(e) => update("idProofNumber", e.target.value)}
                />
              </Field>

              <Field label="Passport Number (if applicable)">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.passportNumber}
                  onChange={(e) => update("passportNumber", e.target.value)}
                />
              </Field>
            </div>
            <FileUploadField
              label="Additional ID Proof Copy"
              value={form.idProofDocUrl}
              disabled={isLocked}
              onChange={(v) => update("idProofDocUrl", v)}
            />
          </div>
        </div>
      </Card>

      {/* SECTION 5: BANK & PAYROLL DETAILS */}
      <Card>
        <CardHeader
          title="5. Bank & Payroll Details"
          desc="Salary account and statutory UAN information."
          action={<Landmark className="h-4 w-4 text-slate-400" />}
        />
        <div className="p-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Bank Name">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.bankName}
              onChange={(e) => update("bankName", e.target.value)}
            />
          </Field>

          <Field label="Account Holder Name">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.accountHolderName}
              onChange={(e) => update("accountHolderName", e.target.value)}
            />
          </Field>

          <Field label="Account Number">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.accountNumber}
              onChange={(e) => update("accountNumber", e.target.value)}
            />
          </Field>

          <Field label="IFSC Code">
            <input
              type="text"
              disabled={isLocked}
              className={`${inputCls} uppercase`}
              value={form.ifscCode}
              onChange={(e) => update("ifscCode", e.target.value.toUpperCase())}
            />
          </Field>

          <Field label="Branch Name">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.bankBranch}
              onChange={(e) => update("bankBranch", e.target.value)}
            />
          </Field>

          <Field label="UAN Number (PF)">
            <input
              type="text"
              disabled={isLocked}
              className={inputCls}
              value={form.uanNumber}
              onChange={(e) => update("uanNumber", e.target.value)}
            />
          </Field>

          <div className="sm:col-span-2 lg:col-span-3 pt-1">
            <FileUploadField
              label="Cancelled Cheque / Bank Passbook Front Page"
              value={form.cancelledChequeUrl}
              disabled={isLocked}
              onChange={(v) => update("cancelledChequeUrl", v)}
            />
          </div>
        </div>
      </Card>

      {/* SECTION 6: EDUCATION & PREVIOUS EMPLOYMENT */}
      <Card>
        <CardHeader
          title="6. Education & Previous Employment"
          desc="Add up to 3 academic qualifications and prior work experience details."
          action={
            <div className="flex items-center gap-2">
              {!isLocked && (form.educations?.length || 0) < 3 && (
                <Btn
                  size="sm"
                  variant="outline"
                  icon={Plus}
                  onClick={() => {
                    const list = form.educations || [];
                    if (list.length >= 3) return;
                    update("educations", [
                      ...list,
                      { qualification: "", institution: "", passingYear: "", percentage: "", docUrl: "" },
                    ]);
                  }}
                >
                  Add Education
                </Btn>
              )}
              <GraduationCap className="h-4 w-4 text-slate-400" />
            </div>
          }
        />
        <div className="p-5 space-y-6">
          {/* Multiple Education Entries (up to 3) */}
          <div className="space-y-4">
            {(form.educations && form.educations.length > 0
              ? form.educations
              : [{ qualification: form.highestQualification || "", institution: form.institutionName || "", passingYear: form.passingYear || "", percentage: "", docUrl: form.educationDocUrl || "" }]
            ).map((edu, idx) => {
              const updateEdu = (field: "qualification" | "institution" | "passingYear" | "percentage" | "docUrl", val: string) => {
                if (isLocked) return;
                const list = [...(form.educations && form.educations.length > 0 ? form.educations : [{ qualification: "", institution: "", passingYear: "", percentage: "", docUrl: "" }])];
                list[idx] = { ...list[idx], [field]: val };
                update("educations", list);
              };

              const removeEdu = () => {
                if (isLocked) return;
                const list = [...(form.educations || [])];
                if (list.length <= 1) return;
                list.splice(idx, 1);
                update("educations", list);
              };

              return (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Education #{idx + 1} {idx === 0 ? "(Highest / Primary)" : ""}
                    </span>
                    {!isLocked && (form.educations?.length || 0) > 1 && (
                      <button
                        type="button"
                        onClick={removeEdu}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Qualification / Degree">
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="e.g. B.Tech, MBA, 12th"
                        className={inputCls}
                        value={edu.qualification}
                        onChange={(e) => updateEdu("qualification", e.target.value)}
                      />
                    </Field>

                    <Field label="University / Institution">
                      <input
                        type="text"
                        disabled={isLocked}
                        className={inputCls}
                        value={edu.institution}
                        onChange={(e) => updateEdu("institution", e.target.value)}
                      />
                    </Field>

                    <Field label="Passing Year">
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="e.g. 2022"
                        className={inputCls}
                        value={edu.passingYear}
                        onChange={(e) => updateEdu("passingYear", e.target.value)}
                      />
                    </Field>

                    <Field label="Percentage / CGPA">
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="e.g. 82% / 8.5 CGPA"
                        className={inputCls}
                        value={edu.percentage}
                        onChange={(e) => updateEdu("percentage", e.target.value)}
                      />
                    </Field>
                  </div>

                  <FileUploadField
                    label={`Education #${idx + 1} Certificate / Marksheet`}
                    value={edu.docUrl}
                    disabled={isLocked}
                    onChange={(v) => updateEdu("docUrl", v)}
                  />
                </div>
              );
            })}
          </div>

          {/* Previous Employment */}
          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Previous Employment Details
            </h4>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Previous Employer (if any)">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.previousEmployer}
                  onChange={(e) => update("previousEmployer", e.target.value)}
                />
              </Field>

              <Field label="Previous Designation">
                <input
                  type="text"
                  disabled={isLocked}
                  className={inputCls}
                  value={form.previousDesignation}
                  onChange={(e) => update("previousDesignation", e.target.value)}
                />
              </Field>

              <Field label="Total Experience">
                <input
                  type="text"
                  disabled={isLocked}
                  placeholder="e.g. 2.5 Years / Fresher"
                  className={inputCls}
                  value={form.totalExperience}
                  onChange={(e) => update("totalExperience", e.target.value)}
                />
              </Field>

              <div className="sm:col-span-2 lg:col-span-3 pt-1">
                <FileUploadField
                  label="Previous Experience / Relieving Letter"
                  value={form.experienceDocUrl}
                  disabled={isLocked}
                  onChange={(v) => update("experienceDocUrl", v)}
                />
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* SECTION 7: DECLARATION & ACTIONS */}
      <Card className="p-5">
        <div className="space-y-4">
          <label className="flex items-start gap-3 cursor-pointer text-xs text-slate-700">
            <input
              type="checkbox"
              disabled={isLocked}
              checked={form.declarationAccepted}
              onChange={(e) => update("declarationAccepted", e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-pine rounded"
            />
            <span>
              I hereby declare that all the information and documents furnished above are true, complete, and accurate to the best of my knowledge. I understand that any false information may lead to disciplinary action.
            </span>
          </label>

          {mode === "employee" && !isLocked && (
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <Btn
                variant="outline"
                icon={Save}
                disabled={saving}
                onClick={() => handleEmployeeAction("draft")}
              >
                {saving ? "Saving..." : "Save Draft"}
              </Btn>
              <Btn
                icon={Send}
                disabled={saving}
                onClick={() => handleEmployeeAction("submit")}
              >
                {saving ? "Submitting..." : form.status === "Submitted" ? "Update Submission" : "Submit Onboarding"}
              </Btn>
            </div>
          )}

          {mode === "hr" && (
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <Btn variant="outline" icon={Save} disabled={saving} onClick={handleHrSave}>
                {saving ? "Saving..." : "Save HR Edits"}
              </Btn>
              {form.status !== "Verified" && (
                <Btn
                  icon={CheckCircle2}
                  disabled={verifying}
                  onClick={() => handleHrStatusAction("verify")}
                >
                  {verifying ? "Verifying..." : "Verify & Lock Onboarding"}
                </Btn>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* HR Request Changes Modal */}
      <Modal
        open={rejectModal}
        onClose={() => setRejectModal(false)}
        title={`Request changes from ${employee.name}`}
        desc="Provide a note explaining what needs to be corrected or re-uploaded."
        footer={
          <>
            <Btn variant="outline" onClick={() => setRejectModal(false)}>
              Cancel
            </Btn>
            <Btn
              variant="danger"
              disabled={verifying}
              onClick={() => handleHrStatusAction("reject", rejectRemarks)}
            >
              {verifying ? "Sending..." : "Return to Employee"}
            </Btn>
          </>
        }
      >
        <Field label="Remarks for employee">
          <textarea
            rows={3}
            className={inputCls}
            placeholder="e.g. Please upload a clearer copy of your PAN card and update your permanent pincode."
            value={rejectRemarks}
            onChange={(e) => setRejectRemarks(e.target.value)}
          />
        </Field>
      </Modal>
    </div>
  );
}
